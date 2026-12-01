-- Sub-steps: a short checklist that belongs to one action.
--
-- Before this, sub-steps were "- [ ] thing" lines inside the notes. That was
-- fine for a quick list but could not carry how-to text or photos, and a
-- repeating chore lost its ticks to the notes text. Now each sub-step is a
-- row with a title, a done state, an optional instruction (short text) and
-- optional photos or videos. Sub-steps belong to their action only: nothing
-- is shared between actions and there are no templates.
--
-- Tables
--   task_substeps        one row per step, ordered by position (ascending).
--   task_substep_media   photos and videos on a step. Files live in the same
--                        private task-media bucket as action media, under
--                        <space_id>/<task_id>/substeps/<file>, so the existing
--                        storage policies (first folder = circle) apply.
--
-- Visibility follows the parent action (can_see_task), writing needs a
-- writer role in the circle, the same as task_attachments. space_id and
-- task_id are set by the server from the parent and follow the action when
-- it moves circle (files stay at their original path, like action media).
--
-- tasks.substep_count / tasks.substep_done_count are kept by a trigger so
-- every card can show "2/5 steps" without another query. Clients cannot set
-- them. Ticking a step counts as activity on the action (updated_at moves).
--
-- Repeating actions: spawn_occurrence (0042) now copies the sub-steps with
-- their instructions and media references, all unticked. The files are not
-- copied: each new media row points at the same storage path, and a file is
-- removed only when no other row still uses it (substep_media_path_in_use).
--
-- Existing "- [ ]" lines in notes are moved into task_substeps at the end of
-- this migration when they form one block (see convert_note_checklists).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.task_substeps (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  title text not null check (char_length(btrim(title, E' \t\n\r')) between 1 and 500),
  instruction text null check (instruction is null or char_length(instruction) <= 4000),
  done boolean not null default false,
  done_at timestamptz null,
  done_by uuid null references public.profiles(id) on delete set null,
  position double precision not null default 0,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);

create index if not exists task_substeps_task_position_idx
  on public.task_substeps (task_id, position);

comment on table public.task_substeps is
  'Sub-steps of one action: title, done, optional instruction. Copied (unticked) onto the next occurrence of a repeating action.';

create table if not exists public.task_substep_media (
  id uuid primary key default gen_random_uuid(),
  substep_id uuid not null references public.task_substeps(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  path text not null,
  media_type text not null check (media_type in ('image', 'video')),
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists task_substep_media_substep_idx
  on public.task_substep_media (substep_id, created_at);
create index if not exists task_substep_media_task_idx
  on public.task_substep_media (task_id);
create index if not exists task_substep_media_path_idx
  on public.task_substep_media (path);

comment on table public.task_substep_media is
  'Photos and videos on a sub-step. Paths are in the task-media bucket and may be shared by occurrences of a repeating action.';

alter table public.tasks
  add column if not exists substep_count integer not null default 0,
  add column if not exists substep_done_count integer not null default 0;

comment on column public.tasks.substep_count is 'How many sub-steps the action has. Set by the server.';
comment on column public.tasks.substep_done_count is 'How many of its sub-steps are ticked. Set by the server.';

-- ---------------------------------------------------------------------------
-- Clients cannot write the counters.
-- ---------------------------------------------------------------------------

create or replace function public.tasks_guard_substep_counts()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('trove.substep_counts', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.substep_count := 0;
    new.substep_done_count := 0;
  else
    new.substep_count := old.substep_count;
    new.substep_done_count := old.substep_done_count;
  end if;
  return new;
end;
$$;

revoke all on function public.tasks_guard_substep_counts() from public, anon, authenticated;

drop trigger if exists tasks_guard_substep_counts on public.tasks;
create trigger tasks_guard_substep_counts
  before insert or update on public.tasks
  for each row execute function public.tasks_guard_substep_counts();

create or replace function public.refresh_substep_counts(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_done integer;
begin
  select count(*), count(*) filter (where done)
    into v_total, v_done
  from public.task_substeps
  where task_id = p_task_id;

  perform set_config('trove.substep_counts', 'on', true);
  update public.tasks
     set substep_count = v_total,
         substep_done_count = v_done
   where id = p_task_id
     and (substep_count is distinct from v_total or substep_done_count is distinct from v_done);
  perform set_config('trove.substep_counts', 'off', true);
end;
$$;

revoke all on function public.refresh_substep_counts(uuid) from public, anon, authenticated;

create or replace function public.task_substeps_count_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_substep_counts(old.task_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and new.done is not distinct from old.done then
    return new;
  end if;
  perform public.refresh_substep_counts(new.task_id);
  return new;
end;
$$;

revoke all on function public.task_substeps_count_changed() from public, anon, authenticated;

drop trigger if exists task_substeps_count_changed on public.task_substeps;
create trigger task_substeps_count_changed
  after insert or update or delete on public.task_substeps
  for each row execute function public.task_substeps_count_changed();

-- ---------------------------------------------------------------------------
-- Before write: parent ids, done stamps, updated_at.
-- ---------------------------------------------------------------------------

create or replace function public.task_substeps_prepare()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    select t.space_id into new.space_id from public.tasks t where t.id = new.task_id;
    if new.space_id is null then
      raise exception 'task_substeps: action not found';
    end if;
    if new.done then
      new.done_at := coalesce(new.done_at, now());
      new.done_by := coalesce(new.done_by, auth.uid());
    else
      new.done_at := null;
      new.done_by := null;
    end if;
  else
    -- A step stays on its action. space_id only changes when the action moves.
    new.task_id := old.task_id;
    if coalesce(current_setting('trove.substep_move', true), '') <> 'on' then
      new.space_id := old.space_id;
    end if;
    if new.done and not old.done then
      new.done_at := now();
      new.done_by := auth.uid();
    elsif not new.done then
      new.done_at := null;
      new.done_by := null;
    else
      new.done_at := old.done_at;
      new.done_by := old.done_by;
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.title := btrim(new.title, E' \t\n\r');
  new.instruction := nullif(btrim(coalesce(new.instruction, ''), E' \t\n\r'), '');
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.task_substeps_prepare() from public, anon, authenticated;

drop trigger if exists task_substeps_prepare on public.task_substeps;
create trigger task_substeps_prepare
  before insert or update on public.task_substeps
  for each row execute function public.task_substeps_prepare();

create or replace function public.task_substep_media_prepare()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    select s.task_id, s.space_id into new.task_id, new.space_id
    from public.task_substeps s
    where s.id = new.substep_id;
    if new.task_id is null then
      raise exception 'task_substep_media: sub-step not found';
    end if;
  elsif coalesce(current_setting('trove.substep_move', true), '') <> 'on' then
    new.substep_id := old.substep_id;
    new.task_id := old.task_id;
    new.space_id := old.space_id;
    new.path := old.path;
  end if;
  return new;
end;
$$;

revoke all on function public.task_substep_media_prepare() from public, anon, authenticated;

drop trigger if exists task_substep_media_prepare on public.task_substep_media;
create trigger task_substep_media_prepare
  before insert or update on public.task_substep_media
  for each row execute function public.task_substep_media_prepare();

-- An action moved circle: its steps (and their media rows) follow.
create or replace function public.tasks_move_substeps()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.space_id is distinct from old.space_id then
    perform set_config('trove.substep_move', 'on', true);
    update public.task_substeps set space_id = new.space_id where task_id = new.id;
    update public.task_substep_media set space_id = new.space_id where task_id = new.id;
    perform set_config('trove.substep_move', 'off', true);
  end if;
  return new;
end;
$$;

revoke all on function public.tasks_move_substeps() from public, anon, authenticated;

drop trigger if exists tasks_move_substeps on public.tasks;
create trigger tasks_move_substeps
  after update of space_id on public.tasks
  for each row execute function public.tasks_move_substeps();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.task_substeps enable row level security;
alter table public.task_substep_media enable row level security;

drop policy if exists "members read task_substeps" on public.task_substeps;
create policy "members read task_substeps"
  on public.task_substeps
  for select
  to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

drop policy if exists "writers add task_substeps" on public.task_substeps;
create policy "writers add task_substeps"
  on public.task_substeps
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

drop policy if exists "writers update task_substeps" on public.task_substeps;
create policy "writers update task_substeps"
  on public.task_substeps
  for update
  to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
        and public.can_see_task(t.space_id, t.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
    )
  );

drop policy if exists "writers delete task_substeps" on public.task_substeps;
create policy "writers delete task_substeps"
  on public.task_substeps
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

drop policy if exists "members read task_substep_media" on public.task_substep_media;
create policy "members read task_substep_media"
  on public.task_substep_media
  for select
  to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

drop policy if exists "writers add task_substep_media" on public.task_substep_media;
create policy "writers add task_substep_media"
  on public.task_substep_media
  for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

drop policy if exists "writers delete task_substep_media" on public.task_substep_media;
create policy "writers delete task_substep_media"
  on public.task_substep_media
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and public.current_space_role(t.space_id) in ('owner', 'admin', 'member')
        and public.can_see_task(t.space_id, t.project_id)
    )
  );

grant select, insert, update, delete on table public.task_substeps to authenticated;
grant select, insert, delete on table public.task_substep_media to authenticated;
grant all on table public.task_substeps to service_role;
grant all on table public.task_substep_media to service_role;

-- True when another sub-step media row still points at this storage path.
-- The caller must be able to see the row they are about to delete.
create or replace function public.substep_media_path_in_use(p_path text, p_except_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.task_substep_media mine
    join public.tasks t on t.id = mine.task_id
    where mine.id = p_except_id
      and mine.path = p_path
      and public.can_see_task(t.space_id, t.project_id)
  )
  and exists (
    select 1
    from public.task_substep_media other
    where other.path = p_path
      and other.id <> p_except_id
  );
$$;

revoke all on function public.substep_media_path_in_use(text, uuid) from public, anon;
grant execute on function public.substep_media_path_in_use(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Copy one action's sub-steps onto another (used for the next occurrence).
-- Unticked, same order, same instructions, media rows pointing at the same
-- files.
-- ---------------------------------------------------------------------------

create or replace function public.copy_substeps(p_from uuid, p_to uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step public.task_substeps;
  v_new uuid;
  v_count integer := 0;
begin
  for v_step in
    select * from public.task_substeps where task_id = p_from order by position, created_at
  loop
    insert into public.task_substeps (task_id, space_id, title, instruction, done, position, created_by)
    values (p_to, v_step.space_id, v_step.title, v_step.instruction, false, v_step.position, v_step.created_by)
    returning id into v_new;

    insert into public.task_substep_media (substep_id, task_id, space_id, path, media_type, created_by, created_at)
    select v_new, p_to, space_id, path, media_type, created_by, created_at
    from public.task_substep_media
    where substep_id = v_step.id;

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.copy_substeps(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- spawn_occurrence from 0042, plus the sub-step copy.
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

      -- Sub-steps come back unticked, with their instructions and media.
      perform public.copy_substeps(p_source.id, v_new_id);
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
-- Move "- [ ]" lines out of notes into sub-steps.
--
-- Only when the checklist lines form one block: between the first and the
-- last checklist line there may be blank lines and indented lines (an
-- indented line becomes the instruction of the step above it), nothing else.
-- Notes where checklists are spread over several sections stay as they are;
-- they still render as a checklist in the notes.
--
-- A short label line ending in ":" right above the block ("Checklist:",
-- "To do:") is removed with it, and runs of blank lines collapse to one.
-- Actions that already have sub-steps are skipped. updated_at is left alone
-- so converted actions do not look freshly edited (Quiet flags, Done this
-- week).
-- ---------------------------------------------------------------------------

create or replace function public.notes_without_checklist_block(p_notes text)
returns table (notes text, steps jsonb)
language plpgsql
immutable
set search_path = public
as $$
declare
  v_lines text[];
  v_n integer;
  v_first integer;
  v_last integer;
  v_i integer;
  v_line text;
  v_match text[];
  v_steps jsonb := '[]'::jsonb;
  v_keep boolean[];
  v_out text[] := '{}';
  v_label integer;
  v_extra text;
  v_prev_blank boolean := false;
  checklist constant text := '^\s*[-*+]\s+\[([ xX])\]\s+(.*\S)\s*$';
begin
  if p_notes is null or p_notes !~ '(^|\n)\s*[-*+]\s+\[[ xX]\]\s+\S' then
    return;
  end if;

  v_lines := string_to_array(replace(p_notes, E'\r\n', E'\n'), E'\n');
  v_n := coalesce(array_length(v_lines, 1), 0);

  for v_i in 1..v_n loop
    if v_lines[v_i] ~ checklist then
      v_first := coalesce(v_first, v_i);
      v_last := v_i;
    end if;
  end loop;
  if v_first is null then
    return;
  end if;

  -- Only one block.
  for v_i in v_first..v_last loop
    v_line := v_lines[v_i];
    if v_line ~ checklist or v_line ~ '^\s*$' or v_line ~ '^\s+\S' then
      continue;
    end if;
    return;
  end loop;

  v_keep := array_fill(true, array[v_n]);

  for v_i in v_first..v_last loop
    v_line := v_lines[v_i];
    v_match := regexp_match(v_line, checklist);
    if v_match is not null then
      v_steps := v_steps || jsonb_build_array(jsonb_build_object(
        'title', left(v_match[2], 500),
        'done', v_match[1] <> ' ',
        'instruction', null
      ));
      v_keep[v_i] := false;
    elsif v_line ~ '^\s+\S' and jsonb_array_length(v_steps) > 0 then
      v_extra := regexp_replace(btrim(v_line), '^[-*+]\s+', '');
      v_steps := jsonb_set(
        v_steps,
        array[(jsonb_array_length(v_steps) - 1)::text, 'instruction'],
        to_jsonb(left(
          coalesce(v_steps -> (jsonb_array_length(v_steps) - 1) ->> 'instruction' || E'\n', '') || v_extra,
          4000
        ))
      );
      v_keep[v_i] := false;
    else
      v_keep[v_i] := false; -- blank line inside the block
    end if;
  end loop;

  -- The label right above the block, when it is only a label.
  v_label := v_first - 1;
  while v_label >= 1 and v_lines[v_label] ~ '^\s*$' loop
    v_label := v_label - 1;
  end loop;
  if v_label >= 1
     and v_lines[v_label] ~ '^\s*(#{1,6}\s+)?(\*\*|__)?[^:\n]{1,40}:(\*\*|__)?\s*$' then
    v_keep[v_label] := false;
  elsif v_label >= 1 and v_lines[v_label] ~ '^\s*#{1,6}\s+\S' then
    -- A heading over nothing but the checklist ("## Setup checklist") goes
    -- too, when the block runs to the next heading or the end.
    v_i := v_last + 1;
    while v_i <= v_n and v_lines[v_i] ~ '^\s*$' loop
      v_i := v_i + 1;
    end loop;
    if v_i > v_n or v_lines[v_i] ~ '^\s*#{1,6}\s+\S' then
      v_keep[v_label] := false;
    end if;
  end if;

  for v_i in 1..v_n loop
    if not v_keep[v_i] then
      continue;
    end if;
    if v_lines[v_i] ~ '^\s*$' then
      if v_prev_blank or array_length(v_out, 1) is null then
        continue;
      end if;
      v_prev_blank := true;
    else
      v_prev_blank := false;
    end if;
    v_out := v_out || v_lines[v_i];
  end loop;

  notes := nullif(btrim(array_to_string(v_out, E'\n'), E' \t\n\r'), '');
  steps := v_steps;
  return next;
end;
$$;

revoke all on function public.notes_without_checklist_block(text) from public, anon, authenticated;

create or replace function public.convert_note_checklists()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task record;
  v_result record;
  v_step jsonb;
  v_pos integer;
  v_count integer := 0;
begin
  for v_task in
    select t.id, t.description, t.created_by, t.updated_at
    from public.tasks t
    where t.description ~ '(^|\n)\s*[-*+]\s+\[[ xX]\]\s+\S'
      and not exists (select 1 from public.task_substeps s where s.task_id = t.id)
    order by t.created_at
    for update
  loop
    select * into v_result from public.notes_without_checklist_block(v_task.description);
    if v_result.steps is null or jsonb_array_length(v_result.steps) = 0 then
      continue;
    end if;

    v_pos := 0;
    for v_step in select value from jsonb_array_elements(v_result.steps) loop
      v_pos := v_pos + 1;
      insert into public.task_substeps (task_id, space_id, title, instruction, done, position, created_by)
      values (
        v_task.id,
        (select space_id from public.tasks where id = v_task.id),
        v_step ->> 'title',
        v_step ->> 'instruction',
        (v_step ->> 'done')::boolean,
        v_pos,
        v_task.created_by
      );
    end loop;

    update public.tasks
       set description = v_result.notes,
           updated_at = v_task.updated_at
     where id = v_task.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.convert_note_checklists() from public, anon, authenticated;

-- updated_at stays as it was while the notes are rewritten.
alter table public.tasks disable trigger tasks_set_updated_at;
select public.convert_note_checklists();
alter table public.tasks enable trigger tasks_set_updated_at;
