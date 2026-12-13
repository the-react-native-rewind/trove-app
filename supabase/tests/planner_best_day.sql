-- Planner "Build your best day" (migration 0045). Rolls back.
-- Run against a local database with the demo seed (or the plain-Postgres
-- bootstrap plus seed). Never run on a hosted project.
--
-- Alex owns Household (a private circle). Sam is not a member of it.

\set ON_ERROR_STOP on

begin;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);

do $$
declare
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  household uuid := 'a6666666-6666-4666-8666-666666666666';
  d date := current_date;
  task_a uuid := 'f1111111-1111-4111-8111-111111111111';
  task_b uuid := 'f2222222-2222-4222-8222-222222222222';
  item_a uuid;
  item_b uuid;
  item_c uuid;
  item_d uuid;
  routine_item uuid;
  morning_id uuid;
  evening_id uuid;
  morning_rank text;
  evening_rank text;
  session public.focus_sessions;
  picked timestamptz;
  failed boolean;
  stats record;
  state record;
begin
  insert into public.tasks (id, space_id, title, status, position, created_by)
  values
    (task_a, household, 'Write the pitch deck', 'todo', 1, alex),
    (task_b, household, 'Call the accountant', 'todo', 2, alex);

  perform public.ensure_today(d);

  -- Routines land in their section, evening below morning.
  morning_id := public.add_today_routine('Lemon water', 'morning', 127::smallint, d, d);
  evening_id := public.add_today_routine('Plan tomorrow', 'evening', 127::smallint, d, d);
  select rank into morning_rank from public.today_routines where id = morning_id;
  select rank into evening_rank from public.today_routines where id = evening_id;
  if (select section from public.today_routines where id = evening_id) <> 'evening' then
    raise exception 'add_today_routine should store the evening section';
  end if;
  if not exists (select 1 from public.today_items where routine_id = morning_id and day = current_date) then
    raise exception 'add_today_routine should add a row to a prepared day';
  end if;
  if public.add_today_routine('Stretch', 'morning', 127::smallint, d, d) is null then
    raise exception 'second morning routine should be created';
  end if;
  if not exists (
    select 1 from public.today_routines
    where text = 'Stretch' and rank < morning_rank collate "C"
  ) then
    raise exception 'a new morning routine should go to the bottom of morning';
  end if;

  failed := false;
  begin
    perform public.add_today_routine('Nope', 'afternoon', 127::smallint, null, d);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'add_today_routine should reject an unknown section';
  end if;

  -- Moving a routine between sections.
  perform public.set_today_routine_section(morning_id, 'evening');
  if (select section from public.today_routines where id = morning_id) <> 'evening' then
    raise exception 'set_today_routine_section should move the routine';
  end if;
  perform public.set_today_routine_section(morning_id, 'morning');

  -- Picks.
  item_a := public.add_today_item(d, null, task_a, d);
  item_b := public.add_today_item(d, 'Go and get cash', null, d);
  item_c := public.add_today_item(d, 'Clean kitchen', null, d);
  item_d := public.add_today_item(d, 'Reply to Nikiri', null, d);
  select id into routine_item from public.today_items where routine_id = morning_id and day = current_date;

  perform public.set_focus_picks(d, array[item_b, item_a]);
  if (select count(*) from public.today_items where id in (item_a, item_b) and focused_at is not null) <> 2 then
    raise exception 'both lines should be picked';
  end if;
  select picked_at into picked from public.today_day_state where today_day_state.day = current_date;
  if picked is null then
    raise exception 'set_focus_picks should stamp picked_at';
  end if;

  -- Re-picking keeps the first picked_at and replaces the set.
  perform public.set_focus_picks(d, array[item_a]);
  if (select picked_at from public.today_day_state where today_day_state.day = current_date) <> picked then
    raise exception 'picked_at should keep its first value';
  end if;
  if (select focused_at from public.today_items where id = item_b) is not null then
    raise exception 're-picking should clear lines no longer picked';
  end if;

  -- There is no limit: four picks are fine, and a given rank moves the line.
  perform public.set_focus_picks(d, array[item_a, item_b, item_c, item_d], array[null, 'zz', null, null]);
  if (select count(*) from public.today_items where id in (item_a, item_b, item_c, item_d) and focused_at is not null) <> 4 then
    raise exception 'set_focus_picks should accept more than three';
  end if;
  if (select rank from public.today_items where id = item_b) <> 'zz' then
    raise exception 'a given rank should move the picked line';
  end if;

  failed := false;
  begin
    perform public.set_focus_picks(d, array[item_a, item_b], array['zz']);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'set_focus_picks should reject a rank list of the wrong length';
  end if;

  failed := false;
  begin
    perform public.set_focus_picks(d, array[routine_item]);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'set_focus_picks should reject a routine line';
  end if;

  -- Moving a picked line to tomorrow clears its pick.
  perform public.set_focus_picks(d, array[item_a, item_c]);
  perform public.move_today_item_to_day(item_c, d + 1, d);
  if (select focused_at from public.today_items where id = item_c) is not null then
    raise exception 'moving a picked line should clear its pick';
  end if;
  perform public.dismiss_today_item(item_a);
  if (select focused_at from public.today_items where id = item_a) is not null then
    raise exception 'dismissing a picked line should clear its pick';
  end if;
  perform public.restore_today_item(item_a);

  -- Repeat on a picked line makes it a routine and clears the pick.
  perform public.set_focus_picks(d, array[item_d]);
  perform public.set_today_repeat(item_d, 127::smallint, 'evening');
  if (select focused_at from public.today_items where id = item_d) is not null then
    raise exception 'a line that becomes a routine should lose its pick';
  end if;
  if not exists (
    select 1 from public.today_routines
    where text = 'Reply to Nikiri' and section = 'evening'
  ) then
    raise exception 'set_today_repeat should create the routine in the given section';
  end if;

  -- The old two-argument call still works and keeps an existing section.
  perform public.set_today_repeat(item_d, 62::smallint);
  if not exists (
    select 1 from public.today_routines
    where text = 'Reply to Nikiri' and section = 'evening' and days = 62
  ) then
    raise exception 'set_today_repeat without a section should keep the evening section';
  end if;

  -- Focus sessions.
  session := public.start_focus_session(task_a, d, item_a, 30::smallint);
  if session.status <> 'running' or session.ends_at - session.started_at <> interval '30 minutes' then
    raise exception 'start_focus_session should start a 30 minute session';
  end if;

  failed := false;
  begin
    perform public.start_focus_session(task_b, d, null, 30::smallint);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'only one session may run at a time';
  end if;

  failed := false;
  begin
    perform public.complete_focus_session(session.id);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'a session cannot complete before its time is up';
  end if;

  perform public.stop_focus_session(session.id);
  if (select status from public.focus_sessions where id = session.id) <> 'abandoned' then
    raise exception 'stop should abandon the session';
  end if;

  -- An expired running session completes lazily on the next read.
  session := public.start_focus_session(task_a, d, item_a, 30::smallint);
  reset role;
  update public.focus_sessions
  set started_at = now() - interval '40 minutes', ends_at = now() - interval '10 minutes'
  where id = session.id;
  set role authenticated;

  select * into state from public.list_focus_state(d, array[task_a, task_b]) where task_id = task_a;
  if state.today_count <> 1 or state.total_count <> 1 or state.running_id is not null then
    raise exception 'an expired session should complete on read, got %', state;
  end if;
  if (select count(*) from public.list_focus_state(d, array[task_a, task_b])) <> 2 then
    raise exception 'list_focus_state should return every task asked for';
  end if;

  -- With no length given, a session takes the person's own length.
  update public.profiles set focus_minutes = 45 where id = alex;
  session := public.start_focus_session(task_b, d, null);
  if session.planned_minutes <> 45 or session.ends_at - session.started_at <> interval '45 minutes' then
    raise exception 'a session should default to profiles.focus_minutes, got %', session.planned_minutes;
  end if;
  select * into state from public.list_focus_state(d, array[task_a]) where task_id = task_b;
  if state.running_id is distinct from session.id then
    raise exception 'list_focus_state should include the running session''s task';
  end if;

  -- Guardrail stats run and count only this kind of day.
  select * into stats from public.planner_finish_stats(d + 1);
  if stats.sample_days < 0 then
    raise exception 'planner_finish_stats should return a row';
  end if;
end $$;

-- Sam cannot see Alex's sessions, start one on Alex's private task, or pick Alex's lines.
select set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', false);

do $$
declare
  failed boolean;
  alex_item uuid;
begin
  if exists (select 1 from public.focus_sessions) then
    raise exception 'RLS should hide other people''s focus sessions';
  end if;

  failed := false;
  begin
    perform public.start_focus_session('f1111111-1111-4111-8111-111111111111', current_date, null, 30::smallint);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'a session cannot start on a task you cannot see';
  end if;

  reset role;
  select id into alex_item
  from public.today_items
  where user_id = 'a1111111-1111-4111-8111-111111111111' and routine_id is null and day = current_date
  limit 1;
  set role authenticated;

  failed := false;
  begin
    perform public.set_focus_picks(current_date, array[alex_item]);
  exception when others then failed := true;
  end;
  if not failed then
    raise exception 'set_focus_picks should reject another person''s line';
  end if;

  if exists (select 1 from public.today_day_state) then
    raise exception 'RLS should hide other people''s day state';
  end if;
end $$;

rollback;
