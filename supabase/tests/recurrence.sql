-- Recurrence date math and the completion trigger.
-- Runs after seed and before rls.sql, inside a transaction that rolls back
-- so the demo counts the RLS checks expect stay intact.
-- Alex owns Garden crew in the seed.

\set ON_ERROR_STOP on

begin;

do $$
declare
  d date;
begin
  d := public.next_recurrence_date('2026-10-03', 'day', 1, null);
  if d <> '2026-10-04' then raise exception 'daily: %', d; end if;

  d := public.next_recurrence_date('2026-10-03', 'day', 10, null);
  if d <> '2026-10-13' then raise exception 'every 10 days: %', d; end if;

  d := public.next_recurrence_date('2026-01-01', 'day', 100, null);
  if d <> '2026-04-10' then raise exception 'interval clamps to 99 days: %', d; end if;

  d := public.next_recurrence_date('2026-10-07', 'week', 1, 3);
  if d <> '2026-10-14' then raise exception 'weekly same weekday: %', d; end if;

  d := public.next_recurrence_date('2026-10-05', 'week', 1, 3);
  if d <> '2026-10-07' then raise exception 'weekly later weekday: %', d; end if;

  d := public.next_recurrence_date('2026-10-05', 'week', 2, 3);
  if d <> '2026-10-14' then raise exception 'every 2 weeks, different weekday: %', d; end if;

  d := public.next_recurrence_date('2026-10-07', 'week', 2, 3);
  if d <> '2026-10-21' then raise exception 'every 2 weeks, same weekday: %', d; end if;

  d := public.next_recurrence_date('2026-10-05', 'week', 1, 0);
  if d <> '2026-10-11' then raise exception 'weekly on Sunday: %', d; end if;

  d := public.next_recurrence_date('2026-10-03', 'week', 1, null);
  if d <> '2026-10-10' then raise exception 'weekly without weekday: %', d; end if;

  d := public.next_recurrence_date('2026-01-31', 'month', 1, null);
  if d <> '2026-02-28' then raise exception 'month end: %', d; end if;

  d := public.next_recurrence_date('2024-01-31', 'month', 1, null);
  if d <> '2024-02-29' then raise exception 'leap month end: %', d; end if;

  d := public.next_recurrence_date('2026-01-31', 'month', 2, null);
  if d <> '2026-03-31' then raise exception 'every 2 months: %', d; end if;

  d := public.next_recurrence_date('2026-03-31', 'month', 1, null);
  if d <> '2026-04-30' then raise exception '31 March: %', d; end if;

  d := public.next_recurrence_date('2026-12-15', 'month', 2, null);
  if d <> '2027-02-15' then raise exception 'across the year: %', d; end if;

  d := public.next_recurrence_date('2024-02-29', 'month', 12, null);
  if d <> '2025-02-28' then raise exception 'leap day plus a year: %', d; end if;

  if public.next_recurrence_date('2026-10-03', null, 1, null) is not null then
    raise exception 'null unit should not produce a date';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);

do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  sam uuid := 'a2222222-2222-4222-8222-222222222222';
  parent uuid := 'c1111111-1111-4111-8111-111111111111';
  label uuid := 'c2222222-2222-4222-8222-222222222222';
  attachment uuid := 'c3333333-3333-4333-8333-333333333333';
  plain uuid := 'c4444444-4444-4444-8444-444444444444';
  undated uuid := 'c5555555-5555-4555-8555-555555555555';
  child public.tasks%rowtype;
  grandchild public.tasks%rowtype;
  n int;
  shared boolean;
  today date := (timezone('utc', now()))::date;
  next_wednesday date;
  pending timestamptz;
begin
  -- The first Wednesday after today: a late weekly repeat catches up rather
  -- than coming back already overdue.
  next_wednesday := today + ((3 - extract(dow from today)::int + 7) % 7);
  if next_wednesday <= today then
    next_wednesday := next_wednesday + 7;
  end if;

  insert into public.labels (id, space_id, name)
  values (label, garden, 'Watering');

  insert into public.tasks (
    id, space_id, title, description, status, position,
    priority, due_date, created_by, external_id,
    repeat_unit, repeat_interval, repeat_weekday
  )
  values (
    parent, garden, 'Water the greenhouse', 'Seedlings dry out by mid-morning.',
    'todo', 10, 'high', '2026-10-07', alex, 'import-greenhouse',
    'week', 1, 3
  );

  insert into public.task_assignees (task_id, user_id, position)
  values (parent, sam, 0), (parent, alex, 1);

  insert into public.task_labels (task_id, label_id) values (parent, label);

  -- The insert policy requires created_by = auth.uid(). The copy below keeps Sam
  -- as the uploader, which only works because the spawn function is security definer.
  insert into public.task_attachments (id, task_id, space_id, path, media_type, created_by)
  values (
    attachment, parent, garden, garden || '/' || parent || '/photo.jpg', 'image', alex
  );
  execute 'reset role';
  update public.task_attachments set created_by = sam where id = attachment;
  execute 'set role authenticated';
  perform set_config('request.jwt.claim.sub', alex::text, false);

  insert into public.user_task_week_plans (user_id, task_id, week_start)
  values (alex, parent, '2026-09-28');

  -- Staying open does not spawn. In progress is still open.
  update public.tasks set title = 'Water the greenhouse beds' where id = parent;
  update public.tasks set status = 'in_progress' where id = parent;
  select count(*) into n from public.tasks where recurrence_source_id = parent;
  if n <> 0 then
    raise exception 'an open task spawned a successor';
  end if;

  update public.tasks set status = 'done' where id = parent;

  select * into child from public.tasks where recurrence_source_id = parent;
  if child.id is null then
    raise exception 'completing a weekly task did not spawn';
  end if;
  if child.status <> 'todo' then
    raise exception 'successor status is %', child.status;
  end if;
  if child.title <> 'Water the greenhouse beds' or child.description <> 'Seedlings dry out by mid-morning.' then
    raise exception 'successor did not keep title and notes';
  end if;
  if child.priority <> 'high' or child.space_id <> garden then
    raise exception 'successor did not keep priority or circle';
  end if;
  if (
    select count(*)
    from public.task_assignees
    where task_id = child.id
      and user_id in (sam, alex)
  ) <> 2 then
    raise exception 'successor did not keep both assignees';
  end if;
  if child.due_date <> next_wednesday then
    raise exception 'successor due date %, expected %', child.due_date, next_wednesday;
  end if;
  -- Same rank as the finished row, or (when another open action holds it)
  -- the next key up with nothing in between.
  if child.rank <> (select rank from public.tasks where id = parent)
     and (
       child.rank collate "C" < (select rank from public.tasks where id = parent)
       or exists (
         select 1 from public.tasks
         where space_id = garden and status <> 'done' and id <> child.id
           and rank collate "C" > (select rank from public.tasks where id = parent)
           and rank collate "C" < child.rank
       )
     ) then
    raise exception 'successor did not keep its place: % vs %', child.rank, (select rank from public.tasks where id = parent);
  end if;
  if (select next_occurrence_at from public.tasks where id = parent) is not null then
    raise exception 'a dated repeat should not wait to come back';
  end if;
  if child.repeat_unit <> 'week' or child.repeat_interval <> 1 or child.repeat_weekday <> 3 then
    raise exception 'successor did not keep the repeat rule';
  end if;
  if child.recurrence_series_id <> parent then
    raise exception 'series id should be the first occurrence';
  end if;
  if child.external_id is not null then
    raise exception 'external_id must stay on the original import';
  end if;
  if child.created_by <> alex then
    raise exception 'created_by should be copied';
  end if;

  select count(*) into n from public.task_labels where task_id = child.id and label_id = label;
  if n <> 1 then
    raise exception 'tag was not copied';
  end if;

  select count(*) into n
  from public.task_attachments
  where task_id = child.id
    and path = garden || '/' || parent || '/photo.jpg'
    and created_by = sam;
  if n <> 1 then
    raise exception 'shared photo row was not copied';
  end if;

  select count(*) into n from public.user_task_week_plans where task_id = child.id;
  if n <> 0 then
    raise exception 'My Week plan should not carry over';
  end if;

  select public.attachment_path_in_use(
    garden || '/' || parent || '/photo.jpg',
    attachment
  ) into shared;
  if shared is not true then
    raise exception 'shared photo path should still be in use';
  end if;

  -- The finished row stays done and still carries the rule.
  if (select status from public.tasks where id = parent) <> 'done' then
    raise exception 'completed occurrence did not stay done';
  end if;

  -- A second write while it is already done does not spawn again.
  update public.tasks set title = 'Water the greenhouse beds' where id = parent;
  update public.tasks set status = 'done' where id = parent;
  select count(*) into n from public.tasks where recurrence_source_id = parent;
  if n <> 1 then
    raise exception 'double-complete spawned % successors', n;
  end if;

  -- Un-complete, then complete again: still one successor.
  update public.tasks set status = 'todo' where id = parent;
  update public.tasks set status = 'done' where id = parent;
  select count(*) into n from public.tasks where recurrence_source_id = parent;
  if n <> 1 then
    raise exception 're-complete spawned % successors', n;
  end if;

  -- The successor can itself spawn, forming a chain rather than a duplicate.
  update public.tasks set status = 'done' where id = child.id;
  select * into grandchild from public.tasks where recurrence_source_id = child.id;
  if grandchild.due_date <> next_wednesday + 7 or grandchild.recurrence_series_id <> parent then
    raise exception 'chain successor is wrong: % %', grandchild.due_date, grandchild.recurrence_series_id;
  end if;

  -- A task that does not repeat does not spawn. Neither does one whose rule
  -- was cleared before it was completed.
  insert into public.tasks (id, space_id, title, status, position, created_by)
  values (plain, garden, 'One-off', 'todo', 11, alex);
  update public.tasks set status = 'done' where id = plain;
  select count(*) into n from public.tasks where recurrence_source_id = plain;
  if n <> 0 then
    raise exception 'one-off task spawned';
  end if;

  insert into public.tasks (
    id, space_id, title, status, position, created_by, due_date, repeat_unit, repeat_interval
  )
  values (undated, garden, 'Whenever', 'todo', 12, alex, null, 'day', 1);
  update public.tasks set repeat_unit = null where id = undated;
  update public.tasks set status = 'done' where id = undated;
  select count(*) into n from public.tasks where recurrence_source_id = undated;
  if n <> 0 then
    raise exception 'stopping the repeat still spawned';
  end if;

  -- No due date: ticking it hides it. Nothing comes back until a day has
  -- passed since it was ticked, and then it has no due date and keeps its rank.
  update public.tasks
  set status = 'todo', repeat_unit = 'day', repeat_interval = 1, due_date = null
  where id = undated;
  update public.tasks set status = 'done' where id = undated;
  select count(*) into n from public.tasks where recurrence_source_id = undated;
  if n <> 0 then
    raise exception 'an undated repeat came back straight away';
  end if;
  select next_occurrence_at into pending from public.tasks where id = undated;
  if pending is null or abs(extract(epoch from pending - (now() + interval '1 day'))) > 5 then
    raise exception 'undated daily repeat should come back in a day, got %', pending;
  end if;

  -- Clients cannot move the time it comes back.
  update public.tasks set next_occurrence_at = now() - interval '1 day' where id = undated;
  if (select next_occurrence_at from public.tasks where id = undated) <> pending then
    raise exception 'a client changed next_occurrence_at';
  end if;

  -- Not yet due: the spawner leaves it alone.
  execute 'reset role';
  perform public.spawn_due_occurrences();
  select count(*) into n from public.tasks where recurrence_source_id = undated;
  if n <> 0 then
    raise exception 'came back before its time';
  end if;

  -- Time passes.
  perform set_config('trove.spawn_recurrence', 'on', true);
  update public.tasks set next_occurrence_at = now() - interval '1 minute' where id = undated;
  perform set_config('trove.spawn_recurrence', 'off', true);
  if public.spawn_due_occurrences() <> 1 then
    raise exception 'spawner did not bring it back';
  end if;
  execute 'set role authenticated';
  perform set_config('request.jwt.claim.sub', alex::text, false);

  select * into child from public.tasks where recurrence_source_id = undated;
  if child.id is null or child.status <> 'todo' then
    raise exception 'undated successor missing';
  end if;
  if child.due_date is not null then
    raise exception 'undated successor has a due date %', child.due_date;
  end if;
  if child.rank <> (select rank from public.tasks where id = undated) then
    raise exception 'undated successor did not keep the rank';
  end if;
  if (select next_occurrence_at from public.tasks where id = undated) is not null then
    raise exception 'pending time was not cleared once it came back';
  end if;

  -- Re-open and tick again after it came back: no second pending occurrence.
  update public.tasks set status = 'todo' where id = undated;
  update public.tasks set status = 'done' where id = undated;
  if (select next_occurrence_at from public.tasks where id = undated) is not null then
    raise exception 're-completing scheduled a second occurrence';
  end if;
end $$;

-- The successor link is not writable by clients.
do $$
begin
  insert into public.tasks (
    space_id, title, status, position, created_by, recurrence_source_id
  )
  values (
    'a4444444-4444-4444-8444-444444444444',
    'Forged link',
    'todo',
    13,
    'a1111111-1111-4111-8111-111111111111',
    'c1111111-1111-4111-8111-111111111111'
  );
  raise exception 'client was able to set recurrence_source_id';
exception
  when others then
    if sqlerrm not like '%recurrence_source_id is set by the server%' then
      raise;
    end if;
end $$;

-- Weekly, every two weeks and monthly undated repeats stay away for the
-- whole gap from the moment they are ticked. Re-opening cancels. A returning
-- occurrence whose rank is now held by another open action takes a fresh key.
do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  weekly uuid;
  fortnightly uuid;
  monthly uuid;
  squatter uuid;
  back public.tasks%rowtype;
  t0 timestamptz := now();
begin
  insert into public.tasks (space_id, title, status, position, created_by, repeat_unit, repeat_interval, repeat_weekday, rank)
  values (garden, 'Clean the porch', 'todo', 20, alex, 'week', 1, 0, 'aV')
  returning id into weekly;
  insert into public.tasks (space_id, title, status, position, created_by, repeat_unit, repeat_interval, rank)
  values (garden, 'Clean the office', 'todo', 21, alex, 'week', 2, 'aU')
  returning id into fortnightly;
  insert into public.tasks (space_id, title, status, position, created_by, repeat_unit, repeat_interval, rank)
  values (garden, 'Descale the kettle', 'todo', 22, alex, 'month', 1, 'aT')
  returning id into monthly;

  update public.tasks set status = 'done' where id in (weekly, fortnightly, monthly);

  if abs(extract(epoch from (select next_occurrence_at from public.tasks where id = weekly) - (t0 + interval '7 days'))) > 5 then
    raise exception 'weekly should come back 7 days after ticking';
  end if;
  if abs(extract(epoch from (select next_occurrence_at from public.tasks where id = fortnightly) - (t0 + interval '14 days'))) > 5 then
    raise exception 'every 2 weeks should come back 14 days after ticking';
  end if;
  if abs(extract(epoch from (select next_occurrence_at from public.tasks where id = monthly) - (t0 + interval '1 month'))) > 5 then
    raise exception 'monthly should come back a month after ticking';
  end if;
  if exists (select 1 from public.tasks where recurrence_source_id in (weekly, fortnightly, monthly)) then
    raise exception 'an undated repeat came back straight away';
  end if;

  -- Re-open before it comes back: cancelled.
  update public.tasks set status = 'todo' where id = monthly;
  if (select next_occurrence_at from public.tasks where id = monthly) is not null then
    raise exception 're-opening did not cancel the pending occurrence';
  end if;

  -- Something else took the porch's place in the meantime.
  insert into public.tasks (space_id, title, status, position, created_by, rank)
  values (garden, 'Film the welcome video', 'todo', 23, alex, 'aV')
  returning id into squatter;

  execute 'reset role';
  perform set_config('trove.spawn_recurrence', 'on', true);
  update public.tasks set next_occurrence_at = now() - interval '1 second' where id = weekly;
  perform set_config('trove.spawn_recurrence', 'off', true);
  perform public.spawn_due_occurrences();
  execute 'set role authenticated';
  perform set_config('request.jwt.claim.sub', alex::text, false);

  select * into back from public.tasks where recurrence_source_id = weekly;
  if back.id is null or back.due_date is not null then
    raise exception 'weekly porch did not come back undated';
  end if;
  if back.rank = 'aV' or not (back.rank collate "C" > 'aV') then
    raise exception 'returning occurrence should sit just above the tie, got %', back.rank;
  end if;
  if exists (
    select 1 from public.tasks
    where space_id = garden and status <> 'done' and rank collate "C" > 'aV' and rank collate "C" < back.rank
  ) then
    raise exception 'returning occurrence jumped over other actions';
  end if;
end $$;

-- rank_between matches fractional-indexing's generateKeyBetween.
reset role;
do $$
begin
  if public.rank_between(null, null) <> 'a0' then raise exception 'empty'; end if;
  if public.rank_between('a0', null) <> 'a1' then raise exception 'after a0'; end if;
  if public.rank_between(null, 'a0') <> 'Zz' then raise exception 'before a0'; end if;
  if public.rank_between('a0', 'a1') <> 'a0V' then raise exception 'a0..a1: %', public.rank_between('a0', 'a1'); end if;
  if public.rank_between('aV', 'aW') <> 'aVV' then raise exception 'aV..aW'; end if;
  if public.rank_between('a0V', 'a1') <> 'a0l' then raise exception 'a0V..a1: %', public.rank_between('a0V', 'a1'); end if;
  if public.rank_between('Zz', 'a0') <> 'ZzV' then raise exception 'Zz..a0: %', public.rank_between('Zz', 'a0'); end if;
  if public.rank_between('a1', 'a3') <> 'a2' then raise exception 'a1..a3'; end if;
end $$;
set role authenticated;

-- A weekly rule with no weekday takes the due date's weekday. An out-of-range
-- interval is clamped. Clearing the rule drops the weekday.
do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  row public.tasks%rowtype;
begin
  insert into public.tasks (
    space_id, title, status, position, created_by, due_date, repeat_unit, repeat_interval
  )
  values (garden, 'Market day', 'todo', 14, alex, '2026-10-05', 'week', 500)
  returning * into row;

  if row.repeat_weekday <> 1 then
    raise exception 'Monday due date should default the weekday, got %', row.repeat_weekday;
  end if;
  if row.repeat_interval <> 99 then
    raise exception 'interval should clamp to 99, got %', row.repeat_interval;
  end if;
  if row.recurrence_series_id <> row.id then
    raise exception 'series id should default to the task id';
  end if;

  update public.tasks set repeat_unit = null where id = row.id returning * into row;
  if row.repeat_unit is not null or row.repeat_weekday is not null or row.repeat_interval <> 1 then
    raise exception 'clearing the rule did not reset the shape';
  end if;
end $$;

reset role;

rollback;
