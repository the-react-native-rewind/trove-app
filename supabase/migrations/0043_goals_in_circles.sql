-- Goals live in circles.
--
-- Goals started as one private list per person (0040). They now belong to a
-- circle, next to its Actions and Projects, so a circle's goal sits with the
-- work that serves it. Still a beta behind profiles.goals_enabled.
--
--   * goals.space_id names the circle. It stays nullable so a client that
--     does not know about circles yet (iOS build 27 and older) can still
--     insert a goal: a trigger files it in the creator's personal circle.
--     Every existing goal is filed there too, and can be moved afterwards.
--   * goals.user_id is now who set the goal, not the only person who can see it.
--   * Members of the circle read its goals. Anyone who can write in the circle
--     (owner, admin, member) can create, edit, reach and delete them. Viewers
--     read only. The creator keeps access to a goal that has no circle.
--   * Links to projects follow the goal: anyone who can edit the goal can tie
--     or untie a project. The link only exposes ids; the projects table's own
--     policies still decide whether the project itself can be read.
--
-- Old clients keep working: their select has no space_id and now simply sees
-- every goal in the person's circles.

alter table public.goals
  add column if not exists space_id uuid references public.spaces(id) on delete cascade;

comment on column public.goals.space_id is
  'The circle this goal belongs to. Filled with the creator''s personal circle when a client leaves it empty.';

create index if not exists goals_space_idx on public.goals (space_id, created_at desc);

-- Existing goals: the creator's personal circle.
update public.goals g
   set space_id = s.id
  from public.spaces s
 where g.space_id is null
   and s.owner_id = g.user_id
   and s.is_default;

-- A goal saved without a circle goes to the creator's personal circle.
create or replace function public.goal_default_space()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.space_id is null then
    select s.id into new.space_id
      from public.spaces s
     where s.owner_id = new.user_id and s.is_default
     limit 1;
  end if;
  return new;
end;
$$;

revoke execute on function public.goal_default_space() from public, anon, authenticated;

drop trigger if exists goals_default_space on public.goals;
create trigger goals_default_space
  before insert or update of space_id on public.goals
  for each row execute function public.goal_default_space();

-- Who can change a goal: a writer in its circle, or the creator of a goal
-- that has no circle. Security definer so goal_projects policies can ask
-- without going through goals' own policies.
create or replace function public.can_edit_goal(p_goal_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.goals g
     where g.id = p_goal_id
       and (
         (g.space_id is not null
           and public.current_space_role(g.space_id) in ('owner', 'admin', 'member'))
         or (g.space_id is null and g.user_id = auth.uid())
       )
  );
$$;

create or replace function public.can_see_goal(p_goal_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.goals g
     where g.id = p_goal_id
       and (
         g.user_id = auth.uid()
         or (g.space_id is not null and public.is_space_member(g.space_id))
       )
  );
$$;

revoke execute on function public.can_edit_goal(uuid) from public, anon;
revoke execute on function public.can_see_goal(uuid) from public, anon;
grant execute on function public.can_edit_goal(uuid) to authenticated;
grant execute on function public.can_see_goal(uuid) to authenticated;

drop policy if exists "read own goals" on public.goals;
drop policy if exists "insert own goals" on public.goals;
drop policy if exists "update own goals" on public.goals;
drop policy if exists "delete own goals" on public.goals;
drop policy if exists "read circle goals" on public.goals;
drop policy if exists "insert circle goals" on public.goals;
drop policy if exists "update circle goals" on public.goals;
drop policy if exists "delete circle goals" on public.goals;

create policy "read circle goals" on public.goals
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (space_id is not null and public.is_space_member(space_id))
  );

-- The insert check runs after the default-circle trigger, so space_id is set.
create policy "insert circle goals" on public.goals
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (space_id is not null and public.current_space_role(space_id) in ('owner', 'admin', 'member'))
      or space_id is null
    )
  );

create policy "update circle goals" on public.goals
  for update to authenticated
  using (
    (space_id is not null and public.current_space_role(space_id) in ('owner', 'admin', 'member'))
    or (space_id is null and user_id = (select auth.uid()))
  )
  with check (
    (space_id is not null and public.current_space_role(space_id) in ('owner', 'admin', 'member'))
    or (space_id is null and user_id = (select auth.uid()))
  );

create policy "delete circle goals" on public.goals
  for delete to authenticated
  using (
    (space_id is not null and public.current_space_role(space_id) in ('owner', 'admin', 'member'))
    or (space_id is null and user_id = (select auth.uid()))
  );

drop policy if exists "read own goal links" on public.goal_projects;
drop policy if exists "insert own goal links" on public.goal_projects;
drop policy if exists "delete own goal links" on public.goal_projects;
drop policy if exists "read circle goal links" on public.goal_projects;
drop policy if exists "insert circle goal links" on public.goal_projects;
drop policy if exists "delete circle goal links" on public.goal_projects;

create policy "read circle goal links" on public.goal_projects
  for select to authenticated
  using (public.can_see_goal(goal_id));

create policy "insert circle goal links" on public.goal_projects
  for insert to authenticated
  with check (public.can_edit_goal(goal_id));

create policy "delete circle goal links" on public.goal_projects
  for delete to authenticated
  using (public.can_edit_goal(goal_id));

comment on table public.goals is
  'Goals, each in a circle. Each names a result: a written outcome, or a number to reach. No due date by design. Beta.';
