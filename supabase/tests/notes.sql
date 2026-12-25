-- Circle notes (0046). Rolls back so later checks still see the seed.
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
  note uuid;
begin
  insert into public.notes (space_id, title, body, pinned, created_by)
  values (garden, 'Movie list', 'Watch Heat', true, alex)
  returning id into note;

  insert into public.notes (space_id, title, body, created_by)
  values (garden, 'Deal outline', 'Draft terms', alex);

  update public.notes set body = 'Watch Heat, then Ronin' where id = note;
end $$;

select set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', false);

do $$
declare
  garden uuid := 'a4444444-4444-4444-8444-444444444444';
  household uuid := 'a6666666-6666-4666-8666-666666666666';
  note uuid;
  n int;
begin
  select count(*) into n from public.notes where space_id = garden;
  if n <> 2 then raise exception 'a circle member should see the circle''s notes, got %', n; end if;

  select id into note from public.notes where title = 'Deal outline';
  update public.notes set pinned = true where id = note;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'a circle member should be able to pin a note'; end if;

  begin
    insert into public.notes (space_id, title, body)
    values (household, 'Not my circle', '');
    raise exception 'a non-member must not add a note to a circle';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', 'a3333333-3333-4333-8333-333333333333', false);

do $$
declare
  note uuid;
  n int;
begin
  select id into note from public.notes where title = 'Movie list';
  if note is null then raise exception 'a viewer should read the circle''s notes'; end if;

  update public.notes set title = 'Viewer edit' where id = note;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a viewer must not edit a note'; end if;

  delete from public.notes where id = note;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a viewer must not delete a note'; end if;

  begin
    insert into public.notes (space_id, title)
    values ('a5555555-5555-4555-8555-555555555555', 'Viewer note');
    raise exception 'a viewer must not add a note';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
