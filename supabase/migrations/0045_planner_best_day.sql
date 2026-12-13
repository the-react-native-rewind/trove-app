-- Planner "Build your best day".
--
-- The Planner (the today_* tables) gains:
--   * Morning and Evening routine sections (today_routines.section)
--   * an evening start time per person (profiles.evening_starts_at)
--   * focus picks: lines marked as the day's focus, as many as the person
--     likes (today_items.focused_at), and per-day state that is not
--     "prepared" (today_day_state)
--   * focus sessions: timed sessions on an action (focus_sessions), with a
--     per-person length (profiles.focus_minutes, 30 by default)
--   * the soft guardrail's personal baseline (planner_finish_stats)
--
-- Everything is additive. Replaced functions keep their old call shapes
-- (new parameters have defaults), so an older app keeps working.

-- 1. Routine sections ---------------------------------------------------------

alter table public.today_routines
  add column section text not null default 'morning',
  add constraint today_routines_section_ok check (section in ('morning', 'evening'));

comment on column public.today_routines.section is
  'Planner section this routine lives in: morning (top) or evening (bottom).';

-- 2. Evening start time ----------------------------------------------------------

alter table public.profiles
  add column evening_starts_at time not null default '18:00';

comment on column public.profiles.evening_starts_at is
  'Device-local time the Planner opens the Evening routine section.';

alter table public.profiles
  add column focus_minutes smallint not null default 30,
  add constraint profiles_focus_minutes_ok check (focus_minutes between 5 and 120);

comment on column public.profiles.focus_minutes is
  'Length of a new focus session in minutes. A session already running keeps its own length.';

-- 3. Focus picks -----------------------------------------------------------------

-- A pick is a mark on a line, not a place in a section: the line stays in the
-- day's one list and keeps its rank. There is no limit on how many.
alter table public.today_items
  add column focused_at timestamptz,
  add constraint today_items_focus_not_routine check (focused_at is null or routine_id is null);

comment on column public.today_items.focused_at is
  'When this line was picked as one of the day''s focus. Null when it is not a pick. Order is rank, as for every line.';

-- Per-day Planner state that is not "prepared". today_days means prepared and
-- must not be written for future days, so it is not overloaded.
create table public.today_day_state (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  day date not null,
  picked_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.today_day_state enable row level security;

create policy "own day state" on public.today_day_state
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.today_day_state from public, anon;
grant select, insert, update, delete on table public.today_day_state to authenticated;
grant all on table public.today_day_state to service_role;

-- 4. Focus sessions ---------------------------------------------------------------

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  today_item_id uuid references public.today_items(id) on delete set null,
  day date not null, -- device-local day it was started on
  planned_minutes smallint not null default 30 check (planned_minutes between 5 and 120),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'running' check (status in ('running', 'completed', 'abandoned')),
  created_at timestamptz not null default now(),
  check (ends_at > started_at)
);

comment on table public.focus_sessions is
  'Personal timed focus sessions on an action. One completed session is one filled circle. Never shown to other circle members.';

create unique index focus_sessions_one_running_idx
  on public.focus_sessions (user_id) where status = 'running';
create index focus_sessions_user_day_idx on public.focus_sessions (user_id, day);
create index focus_sessions_user_task_idx
  on public.focus_sessions (user_id, task_id) where status = 'completed';
create index focus_sessions_task_idx on public.focus_sessions (task_id);
create index focus_sessions_item_idx on public.focus_sessions (today_item_id);

alter table public.focus_sessions enable row level security;

create policy "read own focus sessions" on public.focus_sessions
  for select to authenticated
  using (user_id = (select auth.uid()));
-- No direct insert, update or delete policy: all writes go through the functions below.

revoke all on table public.focus_sessions from public, anon;
grant select on table public.focus_sessions to authenticated;
grant all on table public.focus_sessions to service_role;

-- 5. Routines --------------------------------------------------------------------

-- Bottom key among this person's active routines in one section.
-- Higher keys sort first, so the bottom is under the current minimum.
create or replace function public.today_routine_rank_at_bottom(p_section text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select public.rank_before((
    select min(routine.rank)
    from public.today_routines routine
    where routine.user_id = (select auth.uid())
      and routine.active
      and routine.section = p_section
  ));
$$;
revoke all on function public.today_routine_rank_at_bottom(text) from public, anon;
grant execute on function public.today_routine_rank_at_bottom(text) to authenticated, service_role;

create or replace function public.add_today_routine(
  p_text text,
  p_section text,
  p_days smallint default 127,
  p_day date default null,
  p_as_of date default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_text text := nullif(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'), '');
  v_days smallint := coalesce(p_days, 127);
  v_as_of date := coalesce(p_as_of, (timezone('utc', now()))::date);
  v_rank text;
  v_routine_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if v_text is null then
    raise exception 'Write the routine first';
  end if;
  if char_length(v_text) > 4000 then
    raise exception 'A line can be 4000 characters or fewer';
  end if;
  if p_section is null or p_section not in ('morning', 'evening') then
    raise exception 'Choose morning or evening';
  end if;
  if v_days < 1 or v_days > 127 then
    raise exception 'Choose at least one day';
  end if;

  v_rank := public.today_routine_rank_at_bottom(p_section);

  insert into public.today_routines (user_id, text, task_id, days, rank, active, section)
  values (v_uid, v_text, null, v_days, v_rank, true, p_section)
  returning id into v_routine_id;

  -- A day that is already prepared gets its row now. A later day picks the
  -- routine up when ensure_today prepares it; Tomorrow shows it as a preview.
  if p_day is not null
    and p_day <= v_as_of
    and (v_days::integer & (1 << extract(dow from p_day)::integer)) <> 0
    and exists (
      select 1 from public.today_days prepared
      where prepared.user_id = v_uid and prepared.day = p_day
    )
  then
    insert into public.today_items (user_id, day, text, task_id, routine_id, rank)
    values (v_uid, p_day, v_text, null, v_routine_id, v_rank)
    on conflict do nothing;
  end if;

  return v_routine_id;
end;
$$;
revoke all on function public.add_today_routine(text, text, smallint, date, date) from public, anon;
grant execute on function public.add_today_routine(text, text, smallint, date, date) to authenticated, service_role;

comment on function public.add_today_routine(text, text, smallint, date, date) is
  'Create a Planner routine at the bottom of the Morning or Evening section. When p_day is already prepared, that day gets its row too.';

create or replace function public.set_today_routine_section(p_routine_id uuid, p_section text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_current text;
  v_rank text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_section is null or p_section not in ('morning', 'evening') then
    raise exception 'Choose morning or evening';
  end if;

  select section into v_current
  from public.today_routines
  where id = p_routine_id
    and user_id = v_uid
  for update;
  if not found then
    raise exception 'Routine not found';
  end if;
  if v_current = p_section then
    return;
  end if;

  v_rank := public.today_routine_rank_at_bottom(p_section);

  update public.today_routines
  set section = p_section, rank = v_rank
  where id = p_routine_id
    and user_id = v_uid;

  -- Unticked rows follow the routine to the bottom of the new section.
  update public.today_items
  set rank = v_rank
  where user_id = v_uid
    and routine_id = p_routine_id
    and checked_at is null;
end;
$$;
revoke all on function public.set_today_routine_section(uuid, text) from public, anon;
grant execute on function public.set_today_routine_section(uuid, text) to authenticated, service_role;

comment on function public.set_today_routine_section(uuid, text) is
  'Move a routine between the Morning and Evening sections. It lands at the bottom of the new section.';

-- set_today_repeat gains the section a new routine is created in. The old
-- two-argument function is dropped so a two-argument call is not ambiguous.
drop function if exists public.set_today_repeat(uuid, smallint);

create or replace function public.set_today_repeat(
  p_item_id uuid,
  p_days smallint,
  p_section text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.today_items;
  v_routine_id uuid;
  v_matches boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_section is not null and p_section not in ('morning', 'evening') then
    raise exception 'Choose morning or evening';
  end if;

  select * into v_item
  from public.today_items
  where id = p_item_id
    and user_id = v_uid;
  if not found then
    raise exception 'Line not found';
  end if;

  if p_days is null or p_days = 0 then
    if v_item.routine_id is not null then
      update public.today_routines
      set active = false
      where id = v_item.routine_id
        and user_id = v_uid;
      update public.today_items
      set routine_id = null
      where id = v_item.id;
    end if;
    return v_item.id;
  end if;

  if p_days < 1 or p_days > 127 then
    raise exception 'Choose at least one day';
  end if;

  v_matches := (p_days::integer & (1 << extract(dow from v_item.day)::integer)) <> 0;

  if v_item.routine_id is null then
    insert into public.today_routines (user_id, text, task_id, days, rank, active, section)
    values (v_uid, v_item.text, v_item.task_id, p_days, v_item.rank, true, coalesce(p_section, 'morning'))
    returning id into v_routine_id;
  else
    update public.today_routines
    set
      days = p_days,
      active = true,
      rank = v_item.rank,
      text = v_item.text,
      task_id = v_item.task_id,
      section = coalesce(p_section, section)
    where id = v_item.routine_id
      and user_id = v_uid
    returning id into v_routine_id;
    if v_routine_id is null then
      raise exception 'Line not found';
    end if;
  end if;

  if v_matches then
    -- A routine line cannot hold a focus slot.
    update public.today_items
    set routine_id = v_routine_id, focused_at = null
    where id = v_item.id;
    return v_item.id;
  end if;

  if v_item.checked_at is null then
    delete from public.today_items where id = v_item.id;
    return null;
  end if;

  return v_item.id;
end;
$$;
revoke all on function public.set_today_repeat(uuid, smallint, text) from public, anon;
grant execute on function public.set_today_repeat(uuid, smallint, text) to authenticated;
grant execute on function public.set_today_repeat(uuid, smallint, text) to service_role;

comment on function public.set_today_repeat(uuid, smallint, text) is
  'Start, change, or stop (p_days 0) a Planner routine from one line. A new routine goes in p_section (default morning); an existing one keeps its section unless p_section is given. Applies from that line''s day forward.';

-- 6. Focus picks -----------------------------------------------------------------

create or replace function public.set_focus_picks(p_day date, p_item_ids uuid[], p_ranks text[] default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[] := coalesce(p_item_ids, '{}'::uuid[]);
  v_count integer := coalesce(array_length(v_ids, 1), 0);
  v_valid integer;
  v_index integer;
  v_rank text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_day is null then
    raise exception 'Day is required';
  end if;
  if p_ranks is not null and coalesce(array_length(p_ranks, 1), 0) <> v_count then
    raise exception 'Give one rank per line, or none';
  end if;
  if v_count <> (select count(distinct id) from unnest(v_ids) as id) then
    raise exception 'Pick each line once';
  end if;

  select count(*) into v_valid
  from public.today_items item
  where item.id = any (v_ids)
    and item.user_id = v_uid
    and item.day = p_day
    and item.routine_id is null
    and item.dismissed_at is null;
  if v_valid <> v_count then
    raise exception 'Only lines on that day, and not routines, can be picked';
  end if;

  -- Lines no longer picked lose the mark. Lines still picked keep their stamp.
  update public.today_items
  set focused_at = null
  where user_id = v_uid
    and day = p_day
    and focused_at is not null
    and not (id = any (v_ids));

  for v_index in 1 .. v_count loop
    v_rank := case when p_ranks is null then null else nullif(p_ranks[v_index], '') end;
    update public.today_items
    set
      focused_at = coalesce(focused_at, now()),
      rank = coalesce(v_rank, rank)
    where id = v_ids[v_index]
      and user_id = v_uid;
  end loop;

  if v_count > 0 then
    insert into public.today_day_state (user_id, day, picked_at)
    values (v_uid, p_day, now())
    on conflict (user_id, day) do update
      set picked_at = coalesce(public.today_day_state.picked_at, excluded.picked_at);
  end if;
end;
$$;
revoke all on function public.set_focus_picks(date, uuid[], text[]) from public, anon;
grant execute on function public.set_focus_picks(date, uuid[], text[]) to authenticated, service_role;

comment on function public.set_focus_picks(date, uuid[], text[]) is
  'Set the day''s focus picks: any number of the caller''s non-routine lines on that day. Replaces the day''s picks. p_ranks, when given, is one rank per line (null or empty keeps the line''s rank), so a new pick can rise to the top of the day. The first non-empty pick stamps today_day_state.picked_at.';

-- Moving or dismissing a line clears its slot.
create or replace function public.move_today_item_to_day(
  p_item_id uuid,
  p_day date,
  p_as_of date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.today_items;
  v_rank text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_day is null or p_as_of is null then
    raise exception 'Day is required';
  end if;
  if p_day <> p_as_of and p_day <> (p_as_of + 1) then
    raise exception 'You can move a line to today or tomorrow';
  end if;

  select * into v_item
  from public.today_items
  where id = p_item_id
    and user_id = v_uid;
  if not found then
    raise exception 'Line not found';
  end if;
  if v_item.day = p_day and v_item.dismissed_at is null then
    return;
  end if;
  if p_day > p_as_of and v_item.checked_at is not null then
    raise exception 'Ticked lines stay on their day';
  end if;

  if p_day <= p_as_of then
    perform public.ensure_today(p_day);
  end if;

  delete from public.today_items item
  where item.user_id = v_uid
    and item.day = p_day
    and item.dismissed_at is not null
    and item.id <> v_item.id
    and (
      (v_item.task_id is not null and item.task_id = v_item.task_id)
      or (v_item.routine_id is not null and item.routine_id = v_item.routine_id)
    );

  if v_item.task_id is not null and exists (
    select 1
    from public.today_items item
    where item.user_id = v_uid
      and item.day = p_day
      and item.task_id = v_item.task_id
      and item.dismissed_at is null
      and item.id <> v_item.id
  ) then
    raise exception 'That task is already on that day';
  end if;

  if v_item.routine_id is not null and exists (
    select 1
    from public.today_items item
    where item.user_id = v_uid
      and item.day = p_day
      and item.routine_id = v_item.routine_id
      and item.dismissed_at is null
      and item.id <> v_item.id
  ) then
    raise exception 'That line is already on that day';
  end if;

  if p_day > p_as_of and v_item.task_id is not null and exists (
    select 1
    from public.today_routines routine
    where routine.user_id = v_uid
      and routine.active
      and routine.task_id = v_item.task_id
      and routine.id is distinct from v_item.routine_id
      and (routine.days::integer & (1 << extract(dow from p_day)::integer)) <> 0
      and not exists (
        select 1
        from public.today_items skipped
        where skipped.user_id = v_uid
          and skipped.day = p_day
          and skipped.routine_id = routine.id
          and skipped.dismissed_at is not null
      )
  ) then
    raise exception 'That task is already on that day';
  end if;

  v_rank := public.today_rank_at_bottom(p_day);

  update public.today_items
  set day = p_day, rank = v_rank, dismissed_at = null, focused_at = null
  where id = v_item.id;

  if v_item.routine_id is not null then
    update public.today_routines
    set rank = v_rank
    where id = v_item.routine_id
      and user_id = v_uid
      and active;
  end if;
end;
$$;

create or replace function public.dismiss_today_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.today_items;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_item
  from public.today_items
  where id = p_item_id
    and user_id = v_uid;
  if not found then
    raise exception 'Line not found';
  end if;
  if v_item.checked_at is not null then
    raise exception 'Ticked lines stay on their day';
  end if;
  if v_item.dismissed_at is not null then
    return;
  end if;

  update public.today_items
  set dismissed_at = now(), focused_at = null
  where id = v_item.id;
end;
$$;

create or replace function public.delete_today_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.today_items;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_item
  from public.today_items
  where id = p_item_id
    and user_id = v_uid;
  if not found then
    raise exception 'Line not found';
  end if;

  if v_item.routine_id is not null then
    if v_item.checked_at is not null then
      raise exception 'Ticked lines stay on their day';
    end if;
    if v_item.dismissed_at is null then
      update public.today_items
      set dismissed_at = now(), focused_at = null
      where id = v_item.id;
    end if;
    return;
  end if;

  delete from public.today_items where id = v_item.id;
end;
$$;

-- 7. Focus sessions -------------------------------------------------------------

-- Complete the caller's running session once its time is up. No cron: every
-- read and start calls this first.
create or replace function public.complete_expired_focus_sessions()
returns void
language sql
security definer
set search_path = public
as $$
  update public.focus_sessions
  set status = 'completed', ended_at = ends_at
  where user_id = (select auth.uid())
    and status = 'running'
    and ends_at <= now();
$$;
revoke all on function public.complete_expired_focus_sessions() from public, anon;
grant execute on function public.complete_expired_focus_sessions() to authenticated, service_role;

create or replace function public.start_focus_session(
  p_task_id uuid,
  p_day date,
  p_today_item_id uuid default null,
  p_minutes smallint default null
)
returns public.focus_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_minutes smallint := coalesce(
    p_minutes,
    (select focus_minutes from public.profiles where id = (select auth.uid())),
    30
  );
  v_session public.focus_sessions;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_day is null then
    raise exception 'Day is required';
  end if;
  if v_minutes < 5 or v_minutes > 120 then
    raise exception 'A session is 5 to 120 minutes';
  end if;
  if not exists (
    select 1 from public.tasks t
    where t.id = p_task_id
      and public.is_space_member(t.space_id)
  ) then
    raise exception 'Task not found';
  end if;
  if p_today_item_id is not null and not exists (
    select 1 from public.today_items item
    where item.id = p_today_item_id
      and item.user_id = v_uid
  ) then
    raise exception 'Line not found';
  end if;

  perform public.complete_expired_focus_sessions();

  if exists (
    select 1 from public.focus_sessions s
    where s.user_id = v_uid and s.status = 'running'
  ) then
    raise exception 'A focus session is already running';
  end if;

  insert into public.focus_sessions (user_id, task_id, today_item_id, day, planned_minutes, started_at, ends_at)
  values (v_uid, p_task_id, p_today_item_id, p_day, v_minutes, now(), now() + make_interval(mins => v_minutes))
  returning * into v_session;

  return v_session;
end;
$$;
revoke all on function public.start_focus_session(uuid, date, uuid, smallint) from public, anon;
grant execute on function public.start_focus_session(uuid, date, uuid, smallint) to authenticated, service_role;

comment on function public.start_focus_session(uuid, date, uuid, smallint) is
  'Start a focus session on an action the caller can see. One running session per person. p_minutes defaults to the person''s profiles.focus_minutes. Time comes from the server: clients count down to ends_at.';

create or replace function public.complete_focus_session(p_id uuid)
returns public.focus_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.focus_sessions;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_session
  from public.focus_sessions
  where id = p_id
    and user_id = v_uid
  for update;
  if not found then
    raise exception 'Session not found';
  end if;
  if v_session.status = 'completed' then
    return v_session;
  end if;
  if v_session.status = 'abandoned' then
    raise exception 'That session was stopped';
  end if;
  -- Five seconds of grace for a device clock that runs slightly ahead.
  if now() < v_session.ends_at - interval '5 seconds' then
    raise exception 'That session is still running';
  end if;

  update public.focus_sessions
  set status = 'completed', ended_at = ends_at
  where id = v_session.id
  returning * into v_session;
  return v_session;
end;
$$;
revoke all on function public.complete_focus_session(uuid) from public, anon;
grant execute on function public.complete_focus_session(uuid) to authenticated, service_role;

create or replace function public.stop_focus_session(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  perform public.complete_expired_focus_sessions();

  update public.focus_sessions
  set status = 'abandoned', ended_at = now()
  where id = p_id
    and user_id = v_uid
    and status = 'running';
end;
$$;
revoke all on function public.stop_focus_session(uuid) from public, anon;
grant execute on function public.stop_focus_session(uuid) to authenticated, service_role;

comment on function public.stop_focus_session(uuid) is
  'Stop a running session early. It is abandoned and fills no circle. A session whose time is already up completes instead.';

-- Per-action counts for the circle rows, plus the running session. The running
-- session's action is always included, so the client can say what is running.
create or replace function public.list_focus_state(p_day date, p_task_ids uuid[] default '{}')
returns table (
  task_id uuid,
  today_count integer,
  total_count integer,
  running_id uuid,
  running_started_at timestamptz,
  running_ends_at timestamptz,
  last_completed_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  perform public.complete_expired_focus_sessions();

  return query
  with wanted as (
    select distinct t.id as task_id
    from unnest(coalesce(p_task_ids, '{}'::uuid[])) as t(id)
    union
    select s.task_id from public.focus_sessions s
    where s.user_id = v_uid and s.status = 'running'
  )
  select
    w.task_id,
    (count(*) filter (where s.status = 'completed' and s.day = p_day))::integer,
    (count(*) filter (where s.status = 'completed'))::integer,
    (max(s.id::text) filter (where s.status = 'running'))::uuid,
    max(s.started_at) filter (where s.status = 'running'),
    max(s.ends_at) filter (where s.status = 'running'),
    max(s.ended_at) filter (where s.status = 'completed')
  from wanted w
  left join public.focus_sessions s
    on s.task_id = w.task_id
   and s.user_id = v_uid
  group by w.task_id;
end;
$$;
revoke all on function public.list_focus_state(date, uuid[]) from public, anon;
grant execute on function public.list_focus_state(date, uuid[]) to authenticated, service_role;

comment on function public.list_focus_state(date, uuid[]) is
  'Completes the caller''s expired running session, then returns per-action completed counts (that day and all days) and the running session.';

-- 8. Soft guardrail ---------------------------------------------------------------

create or replace function public.planner_finish_stats(p_day date)
returns table (
  sample_days integer,
  p25_done numeric,
  median_done numeric,
  p75_done numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select
      item.day,
      count(*) filter (where item.checked_at is not null) as done
    from public.today_items item
    where item.user_id = (select auth.uid())
      and item.routine_id is null
      and item.dismissed_at is null
      and item.day >= p_day - 28
      and item.day < p_day
      and (extract(isodow from item.day) >= 6) = (extract(isodow from p_day) >= 6)
    group by item.day
  )
  select
    count(*)::integer,
    (percentile_cont(0.25) within group (order by done))::numeric,
    (percentile_cont(0.5) within group (order by done))::numeric,
    (percentile_cont(0.75) within group (order by done))::numeric
  from days;
$$;
revoke all on function public.planner_finish_stats(date) from public, anon;
grant execute on function public.planner_finish_stats(date) to authenticated, service_role;

comment on function public.planner_finish_stats(date) is
  'How many non-routine lines the caller usually ticks on this kind of day (weekday or weekend), over the 28 days before p_day.';
