-- Sub-steps: counters, RLS, note conversion, and repeat copies.
-- Runs after seed, inside a transaction that rolls back.
-- Alex owns Garden crew; Sam and Jo are members; Sam is not in Household.

\set ON_ERROR_STOP on

begin;

-- ---------------------------------------------------------------------------
-- Note conversion (pure function).
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  -- Label + block at the end.
  select * into r from public.notes_without_checklist_block(
    E'Vet in Santa Fe: C. Primero de Mayo, 19\nChecklist:\n- [ ] Find doggy passports\n- [x] Call vet ahead'
  );
  if r.notes <> 'Vet in Santa Fe: C. Primero de Mayo, 19' then
    raise exception 'label not removed: %', r.notes;
  end if;
  if jsonb_array_length(r.steps) <> 2
     or r.steps -> 0 ->> 'title' <> 'Find doggy passports'
     or (r.steps -> 0 ->> 'done')::boolean
     or not (r.steps -> 1 ->> 'done')::boolean then
    raise exception 'steps wrong: %', r.steps;
  end if;

  -- Only a checklist: notes become empty.
  select * into r from public.notes_without_checklist_block(E'- [ ] One\n- [ ] Two');
  if r.notes is not null or jsonb_array_length(r.steps) <> 2 then
    raise exception 'checklist-only notes: % %', r.notes, r.steps;
  end if;

  -- Indented lines become the instruction of the step above.
  select * into r from public.notes_without_checklist_block(
    E'Before\n\n- [ ] Replace the salt\n  - Under the bottom basket, unscrew the cap\n- [ ] Run on intensivo\n\nAfter'
  );
  if r.notes <> E'Before\n\nAfter' then raise exception 'surrounding notes: %', r.notes; end if;
  if r.steps -> 0 ->> 'instruction' <> 'Under the bottom basket, unscrew the cap' then
    raise exception 'instruction: %', r.steps;
  end if;

  -- Checklists spread across sections stay in the notes.
  select * into r from public.notes_without_checklist_block(
    E'## Phase 1\n- [ ] A\n## Phase 2\n- [ ] B'
  );
  if r.steps is not null then raise exception 'split checklist should be skipped'; end if;

  -- A heading over only the checklist goes with it.
  select * into r from public.notes_without_checklist_block(
    E'## Goal\nShip it.\n\n## Setup checklist\n- [x] One\n- [ ] Two\n\n## Brief\nText'
  );
  if r.notes <> E'## Goal\nShip it.\n\n## Brief\nText' then
    raise exception 'empty heading left: %', r.notes;
  end if;
  -- A heading with its own text stays.
  select * into r from public.notes_without_checklist_block(E'## Steps\n- [ ] One\nAfter the list');
  if r.notes <> E'## Steps\nAfter the list' then raise exception 'heading before text removed: %', r.notes; end if;
  select * into r from public.notes_without_checklist_block(E'## Steps\nIntro text\n- [ ] One');
  if r.notes <> E'## Steps\nIntro text' then raise exception 'heading with text removed: %', r.notes; end if;

  -- A label that is a real sentence stays.
  select * into r from public.notes_without_checklist_block(
    E'This label is a long sentence that explains a lot of things first:\n- [ ] A'
  );
  if r.notes is null then raise exception 'long sentence removed'; end if;

  -- No checklist: no row.
  select * into r from public.notes_without_checklist_block('Just notes');
  if r.steps is not null then raise exception 'plain notes converted'; end if;
end $$;

-- convert_note_checklists keeps updated_at and fills counters.
do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  t1 uuid := gen_random_uuid();
  t2 uuid := gen_random_uuid();
  stamp timestamptz := '2026-11-01 10:00:00+00';
  n integer;
begin
  insert into public.tasks (id, space_id, title, description, status, position, created_by)
  values
    (t1, garden, 'Clean dishwasher', E'Monthly.\nTo do:\n- [ ] Replace the salt\n- [x] Clean the filter\n- [ ] Run it on intensivo', 'todo', 1, alex),
    (t2, garden, 'Big doc', E'## A\n- [ ] x\n## B\n- [ ] y', 'done', 1, alex);
  update public.tasks set updated_at = stamp where id in (t1, t2);
  alter table public.tasks disable trigger tasks_set_updated_at;
  update public.tasks set updated_at = stamp where id in (t1, t2);
  n := public.convert_note_checklists();
  alter table public.tasks enable trigger tasks_set_updated_at;
  if n <> 1 then raise exception 'converted % actions, expected 1', n; end if;

  if (select description from public.tasks where id = t1) <> 'Monthly.' then
    raise exception 'notes after conversion: %', (select description from public.tasks where id = t1);
  end if;
  if (select updated_at from public.tasks where id = t1) <> stamp then
    raise exception 'conversion moved updated_at';
  end if;
  if (select substep_count from public.tasks where id = t1) <> 3
     or (select substep_done_count from public.tasks where id = t1) <> 1 then
    raise exception 'counters after conversion';
  end if;
  if (select string_agg(title, '|' order by position) from public.task_substeps where task_id = t1)
     <> 'Replace the salt|Clean the filter|Run it on intensivo' then
    raise exception 'order after conversion';
  end if;
  if exists (select 1 from public.task_substeps where task_id = t2) then
    raise exception 'split doc converted';
  end if;
  -- Running it again does nothing.
  if public.convert_note_checklists() <> 0 then raise exception 'conversion not idempotent'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- As Alex: write steps, counters, guards.
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  chore uuid;
  s1 uuid;
  s2 uuid;
  s3 uuid;
  stamp timestamptz;
begin
  insert into public.tasks (space_id, title, status, position, created_by, repeat_unit, repeat_interval)
  values (garden, 'Clean bathroom', 'todo', 1, alex, 'week', 1)
  returning id into chore;
  insert into ids values ('chore', chore);

  -- A client cannot set the counters.
  update public.tasks set substep_count = 9, substep_done_count = 9 where id = chore;
  if (select substep_count from public.tasks where id = chore) <> 0 then
    raise exception 'client set substep_count';
  end if;

  insert into public.task_substeps (task_id, space_id, title, instruction, position, created_by)
  values (chore, garden, '  Wash the laundry ', 'Towels at 60, mats at 40', 1, alex)
  returning id into s1;
  insert into public.task_substeps (task_id, space_id, title, position, created_by)
  values (chore, garden, 'Change the toilet cleaner', 2, alex)
  returning id into s2;
  insert into public.task_substeps (task_id, space_id, title, instruction, position, created_by)
  values (chore, garden, 'Light incense', '   ', 3, alex)
  returning id into s3;
  insert into ids values ('s1', s1), ('s2', s2), ('s3', s3);

  if (select title from public.task_substeps where id = s1) <> 'Wash the laundry' then
    raise exception 'title not trimmed';
  end if;
  if (select instruction from public.task_substeps where id = s3) is not null then
    raise exception 'blank instruction should be null';
  end if;
  if (select substep_count from public.tasks where id = chore) <> 3 then
    raise exception 'count after insert: %', (select substep_count from public.tasks where id = chore);
  end if;

  update public.task_substeps set done = true where id = s1;
  if (select substep_done_count from public.tasks where id = chore) <> 1 then
    raise exception 'done count after tick';
  end if;
  if (select done_by from public.task_substeps where id = s1) <> alex
     or (select done_at from public.task_substeps where id = s1) is null then
    raise exception 'done stamps';
  end if;
  update public.task_substeps set done = false where id = s1;
  if (select done_at from public.task_substeps where id = s1) is not null then
    raise exception 'done_at should clear on untick';
  end if;
  update public.task_substeps set done = true where id = s1;

  -- A step cannot be moved onto another action.
  update public.task_substeps set task_id = 'b1111111-1111-4111-8111-111111111111' where id = s2;
  if (select task_id from public.task_substeps where id = s2) <> chore then
    raise exception 'step moved to another action';
  end if;

  -- Media on a step.
  insert into public.task_substep_media (substep_id, task_id, space_id, path, media_type, created_by)
  values (s1, chore, garden, garden || '/' || chore || '/substeps/a.jpg', 'image', alex);
  if (select task_id from public.task_substep_media where substep_id = s1) <> chore then
    raise exception 'media task_id';
  end if;

  -- Deleting a step updates the counters.
  delete from public.task_substeps where id = s3;
  if (select substep_count from public.tasks where id = chore) <> 2 then
    raise exception 'count after delete';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Other people.
-- ---------------------------------------------------------------------------

-- Sam is a member of Garden: reads and ticks.
select set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', false);
do $$
declare
  chore uuid := (select id from ids where name = 'chore');
  s2 uuid := (select id from ids where name = 's2');
begin
  if (select count(*) from public.task_substeps where task_id = chore) <> 2 then
    raise exception 'sam cannot read the steps';
  end if;
  if (select count(*) from public.task_substep_media where task_id = chore) <> 1 then
    raise exception 'sam cannot read step media';
  end if;
  update public.task_substeps set done = true where id = s2;
  if (select substep_done_count from public.tasks where id = chore) <> 2 then
    raise exception 'sam tick did not count';
  end if;
  update public.task_substeps set done = false where id = s2;
end $$;

-- Nobody outside the circle sees or changes anything.
select set_config('request.jwt.claim.sub', 'a9999999-9999-4999-8999-999999999999', false);
do $$
declare
  chore uuid := (select id from ids where name = 'chore');
  s1 uuid := (select id from ids where name = 's1');
  n integer;
begin
  if exists (select 1 from public.task_substeps where task_id = chore) then
    raise exception 'outsider sees steps';
  end if;
  if exists (select 1 from public.task_substep_media where task_id = chore) then
    raise exception 'outsider sees step media';
  end if;
  update public.task_substeps set done = false where id = s1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'outsider ticked a step'; end if;
  begin
    insert into public.task_substeps (task_id, space_id, title)
    values (chore, 'a4444444-4444-4444-8444-444444444444', 'Sneaky');
    raise exception 'outsider added a step';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A viewer reads but cannot write.
reset role;
insert into public.space_members (space_id, user_id, role)
values ('a6666666-6666-4666-8666-666666666666', 'a2222222-2222-4222-8222-222222222222', 'viewer');
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);
do $$
declare
  house uuid := 'a6666666-6666-4666-8666-666666666666';
  t uuid;
  s uuid;
begin
  insert into public.tasks (space_id, title, status, position, created_by)
  values (house, 'Clean dishwasher', 'todo', 1, auth.uid()) returning id into t;
  insert into public.task_substeps (task_id, space_id, title, position) values (t, house, 'Replace the salt', 1)
  returning id into s;
  insert into ids values ('house_task', t), ('house_step', s);
end $$;
select set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', false);
do $$
declare
  s uuid := (select id from ids where name = 'house_step');
  t uuid := (select id from ids where name = 'house_task');
  n integer;
begin
  if (select count(*) from public.task_substeps where task_id = t) <> 1 then
    raise exception 'viewer cannot read steps';
  end if;
  update public.task_substeps set done = true where id = s;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'viewer ticked a step'; end if;
  begin
    insert into public.task_substeps (task_id, space_id, title) values (t, 'a6666666-6666-4666-8666-666666666666', 'No');
    raise exception 'viewer added a step';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Repeats: the next occurrence gets the steps, unticked, with media.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);
do $$
declare
  chore uuid := (select id from ids where name = 'chore');
  next_id uuid;
  shared_path text;
  media_id uuid;
begin
  update public.tasks set status = 'done' where id = chore;
  if (select next_occurrence_at from public.tasks where id = chore) is null then
    raise exception 'undated repeat not scheduled';
  end if;

  execute 'reset role';
  perform set_config('trove.spawn_recurrence', 'on', true);
  update public.tasks set next_occurrence_at = now() - interval '1 minute' where id = chore;
  perform set_config('trove.spawn_recurrence', 'off', true);
  if public.spawn_due_occurrences() <> 1 then
    raise exception 'spawner did not bring it back';
  end if;
  execute 'set role authenticated';
  perform set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);

  select id into next_id from public.tasks where recurrence_source_id = chore;
  if next_id is null then raise exception 'no next occurrence'; end if;
  if (select string_agg(title || ':' || done::text || ':' || coalesce(instruction, '-'), '|' order by position)
      from public.task_substeps where task_id = next_id)
     <> 'Wash the laundry:false:Towels at 60, mats at 40|Change the toilet cleaner:false:-' then
    raise exception 'copied steps: %', (select string_agg(title || ':' || done::text, '|') from public.task_substeps where task_id = next_id);
  end if;
  if (select substep_count from public.tasks where id = next_id) <> 2
     or (select substep_done_count from public.tasks where id = next_id) <> 0 then
    raise exception 'next occurrence counters';
  end if;
  -- The finished one keeps its ticks.
  if (select substep_done_count from public.tasks where id = chore) <> 1 then
    raise exception 'finished occurrence lost its ticks';
  end if;

  select m.path into shared_path
  from public.task_substep_media m
  join public.task_substeps s on s.id = m.substep_id
  where s.task_id = next_id;
  if shared_path is null or shared_path not like '%/substeps/a.jpg' then
    raise exception 'media not copied: %', shared_path;
  end if;

  -- Both rows share the file, so it is in use until one of them is gone.
  select id into media_id from public.task_substep_media where task_id = next_id;
  if not public.substep_media_path_in_use(shared_path, media_id) then
    raise exception 'shared path should be in use';
  end if;
  delete from public.task_substep_media where task_id = chore;
  if public.substep_media_path_in_use(shared_path, media_id) then
    raise exception 'path still in use after the other row went';
  end if;
end $$;

-- Dated repeats copy straight away.
do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  dated uuid;
  next_id uuid;
begin
  insert into public.tasks (space_id, title, status, position, created_by, repeat_unit, repeat_interval, due_date)
  values (garden, 'Bins out', 'todo', 1, auth.uid(), 'week', 1, current_date)
  returning id into dated;
  insert into public.task_substeps (task_id, space_id, title, done, position)
  values (dated, garden, 'Recycling', true, 1), (dated, garden, 'Glass', false, 2);
  update public.tasks set status = 'done' where id = dated;
  select id into next_id from public.tasks where recurrence_source_id = dated;
  if (select count(*) filter (where not done) from public.task_substeps where task_id = next_id) <> 2 then
    raise exception 'dated repeat steps not copied unticked';
  end if;
end $$;

-- Moving an action takes its steps along; deleting it removes them.
do $$
declare
  chore uuid := (select id from ids where name = 'chore');
  house uuid := 'a6666666-6666-4666-8666-666666666666';
  next_id uuid;
begin
  select id into next_id from public.tasks where recurrence_source_id = chore;
  perform public.move_task(next_id, house);
  if exists (select 1 from public.task_substeps where task_id = next_id and space_id <> house) then
    raise exception 'steps did not follow the move';
  end if;
  if exists (select 1 from public.task_substep_media where task_id = next_id and space_id <> house) then
    raise exception 'step media did not follow the move';
  end if;
  delete from public.tasks where id = next_id;
  if exists (select 1 from public.task_substeps where task_id = next_id) then
    raise exception 'steps left after delete';
  end if;
end $$;

reset role;

rollback;
