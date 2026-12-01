-- Goals in circles (0043). Rolls back so later checks still see the seed.
-- Alex owns Garden crew, Choir and Household. Sam is a member of Garden crew
-- and Choir. Priya is made a viewer of Choir here.

\set ON_ERROR_STOP on

begin;

insert into public.space_members (space_id, user_id, role)
values ('a5555555-5555-4555-8555-555555555555', 'a3333333-3333-4333-8333-333333333333', 'viewer')
on conflict (space_id, user_id) do update set role = 'viewer';

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', false);

do $$
declare
  alex uuid := 'a1111111-1111-4111-8111-111111111111';
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  personal uuid;
  got uuid;
begin
  select id into personal from public.spaces where owner_id = alex and is_default;

  -- An old client sends no circle: it lands in the personal circle.
  insert into public.goals (title, result_kind, outcome)
  values ('Old client goal', 'outcome', 'It is done')
  returning space_id into got;
  if got is distinct from personal then
    raise exception 'goal without a circle should land in the personal circle, got %', got;
  end if;

  insert into public.goals (space_id, title, result_kind, target_value, unit, number_format)
  values (garden, 'Garden goal', 'number', 12000, '€', 'currency');

  insert into public.projects (space_id, name, created_by) values (garden, 'Beds', alex);
end $$;

select set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', false);

do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  household uuid := 'a6666666-6666-4666-8666-666666666666';
  goal uuid;
  project uuid;
  n int;
begin
  select count(*) into n from public.goals where title = 'Old client goal';
  if n <> 0 then raise exception 'Sam must not see Alex''s personal goal'; end if;

  select id into goal from public.goals where title = 'Garden goal';
  if goal is null then raise exception 'a circle member should see the circle''s goal'; end if;

  update public.goals set current_value = 500 where id = goal;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'a circle member should be able to move a goal along'; end if;

  select id into project from public.projects where space_id = garden and name = 'Beds';
  insert into public.goal_projects (goal_id, project_id) values (goal, project);

  begin
    insert into public.goals (space_id, title, result_kind, outcome)
    values (household, 'Not my circle', 'outcome', 'x');
    raise exception 'a non-member must not add a goal to a circle';
  exception when insufficient_privilege then null;
  end;

  insert into public.goals (space_id, title, result_kind, outcome)
  values ('a5555555-5555-4555-8555-555555555555', 'Choir goal', 'outcome', 'Sing');
end $$;

select set_config('request.jwt.claim.sub', 'a3333333-3333-4333-8333-333333333333', false);

do $$
declare
  goal uuid;
  n int;
begin
  select id into goal from public.goals where title = 'Choir goal';
  if goal is null then raise exception 'a viewer should read the circle''s goals'; end if;
  update public.goals set title = 'Viewer edit' where id = goal;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a viewer must not edit a goal'; end if;
  delete from public.goals where id = goal;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a viewer must not delete a goal'; end if;

  select count(*) into n from public.goal_projects gp join public.goals g on g.id = gp.goal_id
   where g.title = 'Garden goal';
  if n <> 1 then raise exception 'a Garden member should see the goal''s project link, got %', n; end if;
end $$;

rollback;
