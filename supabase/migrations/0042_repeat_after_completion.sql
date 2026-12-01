-- Repeating actions come back after the interval, not straight away.
--
-- Before this, ticking a repeating action inserted the next occurrence at
-- once, with a due date counted from the old due date. A chore left for a few
-- weeks came back already overdue, and the overdue band put it at the top of
-- the circle. Its manual place was lost too, because the new row took the
-- bottom of an (empty) due-date group.
--
-- Now:
--   * No due date (the usual chore): ticking it sets next_occurrence_at on
--     the finished row to the moment of completion plus the interval (N days,
--     N weeks, or N months; the weekday is not used). Nothing is inserted yet,
--     so every list, count, Today suggestion and MCP tool simply does not see
--     it. spawn_due_occurrences(), run every minute by pg_cron, inserts the
--     next occurrence when that time passes. It has no due date, so it never
--     goes overdue.
--   * A due date the person chose: the next occurrence is inserted straight
--     away, as before, but the date is moved past today, so it never comes
--     back already late.
--   * Either way the new row keeps the finished row's rank, so it returns to
--     the same place in the manual order. When another open action in the
--     circle already holds that rank, it takes a fresh key just above it.
--   * Re-opening the finished row before it comes back cancels the pending
--     occurrence. Clearing the repeat rule does too.
--
-- Clients cannot set next_occurrence_at. The trigger owns it.

alter table public.tasks
  add column if not exists next_occurrence_at timestamptz;

comment on column public.tasks.next_occurrence_at is
  'On a finished repeating task with no due date: when the next occurrence appears. Null once it has appeared, or when nothing is pending. Set by the server.';

create index if not exists tasks_next_occurrence_at_idx
  on public.tasks (next_occurrence_at)
  where next_occurrence_at is not null;

-- ---------------------------------------------------------------------------
-- Fractional keys between two keys. Ports generateKeyBetween from
-- fractional-indexing (base 62), so a key made here sorts the same in the app.
-- ---------------------------------------------------------------------------

create or replace function public.rank_midpoint(a text, b text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  digits constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  n integer := 0;
  digit_a integer;
  digit_b integer;
begin
  a := coalesce(a, '');
  if b is not null and a collate "C" >= b collate "C" then
    raise exception 'rank_midpoint: % >= %', a, b;
  end if;
  if right(a, 1) = '0' or (b is not null and right(b, 1) = '0') then
    raise exception 'rank_midpoint: trailing zero';
  end if;
  if b is not null and b <> '' then
    while coalesce(nullif(substr(a, n + 1, 1), ''), '0') = substr(b, n + 1, 1) loop
      n := n + 1;
    end loop;
    if n > 0 then
      return left(b, n) || public.rank_midpoint(substr(a, n + 1), substr(b, n + 1));
    end if;
  end if;
  digit_a := case when a = '' then 0 else strpos(digits, left(a, 1)) - 1 end;
  digit_b := case when b is null then length(digits) else strpos(digits, left(b, 1)) - 1 end;
  if digit_b - digit_a > 1 then
    return substr(digits, (digit_a + digit_b + 1) / 2 + 1, 1);
  end if;
  if b is not null and length(b) > 1 then
    return left(b, 1);
  end if;
  return substr(digits, digit_a + 1, 1) || public.rank_midpoint(substr(a, 2), null);
end;
$$;

-- generateKeyBetween(a, b). Either side may be null (open end).
create or replace function public.rank_between(a text, b text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  ia text;
  ib text;
  i text;
begin
  a := nullif(a, '');
  b := nullif(b, '');
  if a is null and b is null then
    return 'a0';
  end if;
  if a is null then
    return public.rank_before(b);
  end if;
  ia := left(a, public.rank_integer_length(left(a, 1)));
  if b is null then
    i := public.rank_increment_integer(ia);
    if i is null then
      return ia || public.rank_midpoint(substr(a, length(ia) + 1), null);
    end if;
    return i;
  end if;
  if a collate "C" >= b collate "C" then
    raise exception 'rank_between: % >= %', a, b;
  end if;
  ib := left(b, public.rank_integer_length(left(b, 1)));
  if ia = ib then
    return ia || public.rank_midpoint(substr(a, length(ia) + 1), substr(b, length(ib) + 1));
  end if;
  i := public.rank_increment_integer(ia);
  if i is not null and i collate "C" < b collate "C" then
    return i;
  end if;
  return ia || public.rank_midpoint(substr(a, length(ia) + 1), null);
end;
$$;

revoke all on function public.rank_midpoint(text, text) from public, anon, authenticated;
revoke all on function public.rank_between(text, text) from public, anon, authenticated;

-- The rank a returning occurrence takes: the finished row's rank, unless
-- another open action in the circle holds it, then a key just above it.
-- No rank to copy: the bottom of the circle.
create or replace function public.rank_for_occurrence(p_space_id uuid, p_rank text, p_exclude uuid)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v_higher text;
begin
  if p_rank is null or p_rank = '' then
    return public.rank_before((
      select min(t.rank) from public.tasks t
      where t.space_id = p_space_id and t.status <> 'done'
    ));
  end if;
  if not exists (
    select 1 from public.tasks t
    where t.space_id = p_space_id
      and t.status <> 'done'
      and t.id is distinct from p_exclude
      and t.rank = p_rank
  ) then
    return p_rank;
  end if;
  select min(t.rank) into v_higher
  from public.tasks t
  where t.space_id = p_space_id
    and t.status <> 'done'
    and t.rank > p_rank collate "C";
  return public.rank_between(p_rank, v_higher);
end;
$$;

revoke all on function public.rank_for_occurrence(uuid, text, uuid) from public, anon, authenticated;

-- How long a finished undated repeat stays away.
create or replace function public.repeat_gap(p_unit text, p_interval integer)
returns interval
language sql
immutable
set search_path = public
as $$
  select case p_unit
    when 'day' then make_interval(days => least(99, greatest(1, coalesce(p_interval, 1))))
    when 'week' then make_interval(weeks => least(99, greatest(1, coalesce(p_interval, 1))))
    when 'month' then make_interval(months => least(99, greatest(1, coalesce(p_interval, 1))))
  end;
$$;

revoke all on function public.repeat_gap(text, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Insert the next occurrence of p_source. Shared by the completion trigger
-- (dated repeats) and spawn_due_occurrences (undated repeats). Returns the
-- new id, or null when that occurrence already exists.
-- ---------------------------------------------------------------------------

create or replace function public.spawn_occurrence(p_source public.tasks, p_due date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_id uuid;
begin
  perform set_config('trove.spawn_recurrence', 'on', true);
  begin
    insert into public.tasks (
      space_id,
      project_id,
      title,
      description,
      status,
      position,
      priority,
      due_date,
      rank,
      created_by,
      repeat_unit,
      repeat_interval,
      repeat_weekday,
      recurrence_series_id,
      recurrence_source_id
    )
    values (
      p_source.space_id,
      p_source.project_id,
      p_source.title,
      p_source.description,
      'todo',
      extract(epoch from clock_timestamp()) * 1000,
      p_source.priority,
      p_due,
      public.rank_for_occurrence(p_source.space_id, p_source.rank, p_source.id),
      p_source.created_by,
      p_source.repeat_unit,
      p_source.repeat_interval,
      p_source.repeat_weekday,
      coalesce(p_source.recurrence_series_id, p_source.id),
      p_source.id
    )
    on conflict (recurrence_source_id) do nothing
    returning id into v_new_id;

    if v_new_id is not null then
      -- Only people still in the circle come along.
      insert into public.task_assignees (task_id, user_id, position, created_at)
      select v_new_id, a.user_id, a.position, a.created_at
      from public.task_assignees a
      join public.space_members m
        on m.space_id = p_source.space_id
       and m.user_id = a.user_id
      where a.task_id = p_source.id;

      insert into public.task_labels (task_id, label_id)
      select v_new_id, label_id
      from public.task_labels
      where task_id = p_source.id;

      insert into public.task_attachments (task_id, space_id, path, media_type, created_by)
      select v_new_id, space_id, path, media_type, created_by
      from public.task_attachments
      where task_id = p_source.id;
    end if;

    perform set_config('trove.spawn_recurrence', 'off', true);
  exception
    when others then
      perform set_config('trove.spawn_recurrence', 'off', true);
      raise;
  end;
  return v_new_id;
end;
$$;

revoke all on function public.spawn_occurrence(public.tasks, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Before insert or update: own next_occurrence_at.
-- ---------------------------------------------------------------------------

create or replace function public.tasks_schedule_next_occurrence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.next_occurrence_at := null;
    return new;
  end if;

  -- spawn_due_occurrences clears it once the occurrence is in.
  if coalesce(current_setting('trove.spawn_recurrence', true), '') = 'on' then
    return new;
  end if;

  if new.status is distinct from 'done' or new.repeat_unit is null then
    -- Reopened, or no longer repeating: nothing comes back.
    new.next_occurrence_at := null;
  elsif old.status is distinct from 'done' then
    -- Just finished. Undated repeats come back after the gap, once.
    if new.due_date is null
       and not exists (select 1 from public.tasks t where t.recurrence_source_id = new.id) then
      new.next_occurrence_at := now() + public.repeat_gap(new.repeat_unit, new.repeat_interval);
    else
      new.next_occurrence_at := null;
    end if;
  else
    -- Still finished: keep what the server set.
    new.next_occurrence_at := old.next_occurrence_at;
  end if;
  return new;
end;
$$;

revoke all on function public.tasks_schedule_next_occurrence() from public, anon, authenticated;

drop trigger if exists tasks_schedule_next_occurrence on public.tasks;
create trigger tasks_schedule_next_occurrence
  before insert or update on public.tasks
  for each row execute function public.tasks_schedule_next_occurrence();

-- ---------------------------------------------------------------------------
-- After the status changes into done: dated repeats get their next
-- occurrence now, on the first date after today. Undated repeats wait for
-- spawn_due_occurrences.
-- ---------------------------------------------------------------------------

create or replace function public.tasks_spawn_next_occurrence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (timezone('utc', now()))::date;
  v_due date;
  v_steps integer := 0;
begin
  if tg_op <> 'UPDATE' or new.status is distinct from 'done' or old.status = 'done' then
    return new;
  end if;
  if new.repeat_unit is null or new.due_date is null then
    return new;
  end if;

  v_due := public.next_recurrence_date(
    new.due_date, new.repeat_unit, new.repeat_interval, new.repeat_weekday
  );
  while v_due is not null and v_due <= v_today and v_steps < 5000 loop
    v_due := public.next_recurrence_date(
      v_due, new.repeat_unit, new.repeat_interval, new.repeat_weekday
    );
    v_steps := v_steps + 1;
  end loop;

  perform public.spawn_occurrence(new, v_due);
  return new;
end;
$$;

revoke all on function public.tasks_spawn_next_occurrence() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Bring back every undated repeat whose time has come. Safe to run at any
-- time and from several sessions at once. Returns how many came back.
-- ---------------------------------------------------------------------------

create or replace function public.spawn_due_occurrences()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.tasks;
  v_count integer := 0;
begin
  for v_row in
    select *
    from public.tasks
    where next_occurrence_at is not null
      and next_occurrence_at <= now()
    order by next_occurrence_at
    limit 500
    for update skip locked
  loop
    begin
      if v_row.status = 'done' and v_row.repeat_unit is not null then
        if public.spawn_occurrence(v_row, null) is not null then
          v_count := v_count + 1;
        end if;
      end if;
      perform set_config('trove.spawn_recurrence', 'on', true);
      update public.tasks set next_occurrence_at = null where id = v_row.id;
      perform set_config('trove.spawn_recurrence', 'off', true);
    exception
      when others then
        perform set_config('trove.spawn_recurrence', 'off', true);
        raise warning 'spawn_due_occurrences: task % failed: %', v_row.id, sqlerrm;
    end;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.spawn_due_occurrences() from public, anon, authenticated;

-- Every minute on the hosted project. Plain Postgres (local checks) has no
-- pg_cron, so the tests call spawn_due_occurrences() directly.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    perform cron.schedule(
      'trove-spawn-repeats',
      '* * * * *',
      'select public.spawn_due_occurrences()'
    );
  end if;
end $$;
