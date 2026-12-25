-- Notes: a flat scratchpad inside a circle.
--
-- A note is a title and a body, nothing more. No folders. Pinned notes float
-- to the top of the circle's Notes tab; the rest follow by most recently
-- updated. Every member of the circle can read its notes, including viewers
-- and members limited to some projects. Owners, admins, and members can
-- create, edit, pin, and delete. Viewers read only.
--
-- Circles are still called spaces in the database, so the foreign key is
-- space_id, matching projects and tasks.

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  title text not null default '',
  body text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notes drop constraint if exists notes_title_len;
alter table public.notes
  add constraint notes_title_len
  check (char_length(title) <= 200);

alter table public.notes drop constraint if exists notes_body_len;
alter table public.notes
  add constraint notes_body_len
  check (char_length(body) <= 20000);

create index if not exists notes_space_pin_updated_idx
  on public.notes (space_id, pinned desc, updated_at desc);

comment on table public.notes is
  'A flat scratchpad inside one circle. Pinned notes sit above the rest, which follow by most recently updated.';

comment on column public.notes.pinned is
  'When true, the note floats to the top of the circle''s Notes list.';

-- Keep a note in its circle, trim the title, and stamp the author.
create or replace function public.notes_prepare()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.space_id is distinct from old.space_id then
    raise exception 'A note stays in its circle';
  end if;

  new.title := btrim(coalesce(new.title, ''));
  if char_length(new.title) > 200 then
    raise exception 'Note title must be 200 characters or fewer';
  end if;

  new.body := coalesce(new.body, '');
  if char_length(new.body) > 20000 then
    raise exception 'Note body must be 20000 characters or fewer';
  end if;

  if tg_op = 'INSERT' and new.created_by is null then
    new.created_by := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists notes_prepare on public.notes;
create trigger notes_prepare
  before insert or update on public.notes
  for each row execute function public.notes_prepare();

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

revoke all on function public.notes_prepare() from public, anon, authenticated;

alter table public.notes enable row level security;

drop policy if exists "members read notes" on public.notes;
create policy "members read notes"
  on public.notes
  for select
  to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "writers insert notes" on public.notes;
create policy "writers insert notes"
  on public.notes
  for insert
  to authenticated
  with check (
    public.current_space_role(space_id) in ('owner', 'admin', 'member')
    and created_by = (select auth.uid())
  );

drop policy if exists "writers update notes" on public.notes;
create policy "writers update notes"
  on public.notes
  for update
  to authenticated
  using (
    public.current_space_role(space_id) in ('owner', 'admin', 'member')
  )
  with check (
    public.current_space_role(space_id) in ('owner', 'admin', 'member')
  );

drop policy if exists "writers delete notes" on public.notes;
create policy "writers delete notes"
  on public.notes
  for delete
  to authenticated
  using (
    public.current_space_role(space_id) in ('owner', 'admin', 'member')
  );

revoke all on table public.notes from public, anon;
grant select, insert, update, delete on table public.notes to authenticated;
grant all on table public.notes to service_role;
