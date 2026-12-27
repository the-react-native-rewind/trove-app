-- Planner lines can also move back a day, to yesterday. Someone working
-- past midnight can send a line back onto the day they are still on.
-- Same function as 0045 otherwise.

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
  if p_day not in (p_as_of - 1, p_as_of, p_as_of + 1) then
    raise exception 'You can move a line to yesterday, today or tomorrow';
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
