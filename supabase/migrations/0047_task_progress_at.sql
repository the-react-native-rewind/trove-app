-- When an action last moved forward. The app counts how long an action has
-- been stuck from this (or from created_at before any progress), asks for a
-- next step past a week, and warms the card the longer it sits.
--
-- Progress is a sub-step added or ticked. Focus sessions are personal and
-- never shown to the rest of the circle, so they do not stamp it.
--
-- Only the server writes the column.

alter table public.tasks
  add column if not exists progress_at timestamptz;

comment on column public.tasks.progress_at is
  'When a sub-step was last added or ticked. Null before any. Set by the server.';

create or replace function public.tasks_guard_progress_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('trove.task_progress', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.progress_at := null;
  else
    new.progress_at := old.progress_at;
  end if;
  return new;
end;
$$;

revoke all on function public.tasks_guard_progress_at() from public, anon, authenticated;

drop trigger if exists tasks_guard_progress_at on public.tasks;
create trigger tasks_guard_progress_at
  before insert or update on public.tasks
  for each row execute function public.tasks_guard_progress_at();

create or replace function public.task_substeps_mark_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and not (new.done and not old.done) then
    return new;
  end if;
  perform set_config('trove.task_progress', 'on', true);
  update public.tasks set progress_at = now() where id = new.task_id;
  perform set_config('trove.task_progress', 'off', true);
  return new;
end;
$$;

revoke all on function public.task_substeps_mark_progress() from public, anon, authenticated;

drop trigger if exists task_substeps_mark_progress on public.task_substeps;
create trigger task_substeps_mark_progress
  after insert or update of done on public.task_substeps
  for each row execute function public.task_substeps_mark_progress();
