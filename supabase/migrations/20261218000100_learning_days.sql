-- Learning days: numbered plans per learner, separate from calendar dates (DEC-35).
-- Writes only through security definer functions (DEC-27).

alter table public.daily_plans add column seq int;
update public.daily_plans p
   set seq = r.rn
  from (
    select id, row_number() over (partition by user_id order by local_day, created_at, id) as rn
      from public.daily_plans
  ) r
 where r.id = p.id;
alter table public.daily_plans alter column seq set not null;
alter table public.daily_plans add constraint daily_plans_user_seq_key unique (user_id, seq);
alter table public.daily_plans drop constraint daily_plans_user_id_local_day_key;
alter table public.daily_plans add column assessed_at timestamptz null;
create index daily_plans_user_day_idx on public.daily_plans (user_id, local_day);

alter table public.plan_tasks drop constraint plan_tasks_kind_check;
alter table public.plan_tasks add constraint plan_tasks_kind_check check (kind in (
  'prior_learner_action',
  'due_review',
  'matured_assigned_check',
  'assigned_replacement',
  'unassigned_new_skill',
  'unassigned_new_sense',
  'simulation_obligation',
  'same_day_recall',
  'day_assessment'
));

-- Internal helpers: not callable by clients.
create function public.check_plan_tasks(p_tasks jsonb) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_elem jsonb;
  v_min jsonb;
begin
  if p_tasks is null or jsonb_typeof(p_tasks) <> 'array' then
    raise exception 'invalid_tasks' using errcode = '22023';
  end if;
  for v_elem in select value from jsonb_array_elements(p_tasks) loop
    v_min := case when jsonb_typeof(v_elem) = 'object' then v_elem -> 'minutes' end;
    if jsonb_typeof(v_elem) <> 'object'
       or jsonb_typeof(v_elem -> 'id') is distinct from 'string'
       or btrim(v_elem ->> 'id') = ''
       or jsonb_typeof(v_elem -> 'kind') is distinct from 'string'
       or jsonb_typeof(v_min) is distinct from 'number'
       or (v_min #>> '{}')::numeric <> trunc((v_min #>> '{}')::numeric)
       or abs((v_min #>> '{}')::numeric) > 2147483647
    then
      raise exception 'invalid_tasks' using errcode = '22023';
    end if;
  end loop;
end;
$$;

create function public.plan_json(p_plan_id uuid) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id', p.id,
           'seq', p.seq,
           'local_day', p.local_day,
           'assessed_at', p.assessed_at,
           'tasks', coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'task_id', t.task_id,
                        'position', t.position,
                        'kind', t.kind,
                        'minutes', t.minutes,
                        'status', t.status,
                        'completed_at', t.completed_at
                      ) order by t.position)
               from public.plan_tasks t
              where t.plan_id = p.id and t.user_id = p.user_id
           ), '[]'::jsonb)
         )
    from public.daily_plans p
   where p.id = p_plan_id;
$$;

-- Creates the plan with the next seq for the caller; the caller holds the per-user lock.
create function public.insert_learning_day(p_uid uuid, p_tasks jsonb) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_plan uuid;
  v_seq int;
begin
  select coalesce(max(seq), 0) + 1 into v_seq from public.daily_plans where user_id = p_uid;
  insert into public.daily_plans (user_id, local_day, seq)
  values (p_uid, (now() at time zone 'Asia/Jerusalem')::date, v_seq)
  returning id into v_plan;
  insert into public.plan_tasks (plan_id, user_id, task_id, position, kind, minutes)
  select v_plan, p_uid, t.value ->> 'id', t.ord::int, t.value ->> 'kind',
         (t.value ->> 'minutes')::numeric::int
    from jsonb_array_elements(p_tasks) with ordinality as t(value, ord);
  return v_plan;
end;
$$;

create function public.start_learning_day(p_after_seq int, p_tasks jsonb) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_latest int;
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.check_plan_tasks(p_tasks);
  if p_after_seq is null or p_after_seq < 0 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('learning_day:' || v_uid::text, 0));

  select id into v_plan from public.daily_plans
   where user_id = v_uid and seq = p_after_seq + 1;
  if v_plan is not null then
    return v_plan;
  end if;

  select coalesce(max(seq), 0) into v_latest from public.daily_plans where user_id = v_uid;
  if v_latest <> p_after_seq then
    raise exception 'out_of_order' using errcode = '23514';
  end if;

  return public.insert_learning_day(v_uid, p_tasks);
end;
$$;

create function public.get_current_plan() returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select id into v_plan from public.daily_plans
   where user_id = v_uid order by seq desc limit 1;
  if v_plan is null then
    return null;
  end if;
  return public.plan_json(v_plan);
end;
$$;

create function public.get_plan_by_seq(p_seq int) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select id into v_plan from public.daily_plans where user_id = v_uid and seq = p_seq;
  if v_plan is null then
    return null;
  end if;
  return public.plan_json(v_plan);
end;
$$;

create function public.list_learning_days() returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'seq', p.seq,
               'id', p.id,
               'local_day', p.local_day,
               'created_at', p.created_at,
               'assessed_at', p.assessed_at,
               'pending', (select count(*) from public.plan_tasks t
                            where t.plan_id = p.id and t.status = 'pending'),
               'done', (select count(*) from public.plan_tasks t
                         where t.plan_id = p.id and t.status = 'done')
             ) order by p.seq)
      from public.daily_plans p
     where p.user_id = v_uid
  ), '[]'::jsonb);
end;
$$;

create function public.mark_day_assessed(p_plan_id uuid) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform 1 from public.daily_plans where id = p_plan_id and user_id = v_uid for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.daily_plans set assessed_at = now()
   where id = p_plan_id and user_id = v_uid and assessed_at is null;
end;
$$;

create function public.list_plan_attempts(p_plan_id uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_prefix text := p_plan_id::text || ':';
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform 1 from public.daily_plans where id = p_plan_id and user_id = v_uid;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'task_slot_id', o.task_slot_id,
               'item_id', o.item_id,
               'family_id', o.family_id,
               'sense_ids', to_jsonb(o.sense_ids),
               'evidence_type', o.evidence_type,
               'phase', o.phase,
               'outcome', a.outcome,
               'confidence', a.confidence,
               'aided', a.aided,
               'submitted_at', a.submitted_at
             ) order by a.submitted_at, a.id)
      from public.opportunities o
      join public.attempts a on a.opportunity_id = o.id
     where o.user_id = v_uid
       and left(o.task_slot_id, length(v_prefix)) = v_prefix
  ), '[]'::jsonb);
end;
$$;

create function public.list_seen_families() returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('sense_id', s.sense_id, 'family_id', s.family_id)
                     order by s.sense_id, s.family_id)
      from (
        select distinct sid as sense_id, o.family_id
          from public.opportunities o
          join public.attempts a on a.opportunity_id = o.id,
               unnest(o.sense_ids) as sid
         where o.user_id = v_uid
      ) s
  ), '[]'::jsonb);
end;
$$;

-- Older clients: same signatures, new behaviour.
create or replace function public.save_daily_plan(p_tasks jsonb) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.check_plan_tasks(p_tasks);

  perform pg_advisory_xact_lock(hashtextextended('learning_day:' || v_uid::text, 0));

  select id into v_plan from public.daily_plans
   where user_id = v_uid and local_day = v_day
   order by seq desc limit 1;
  if v_plan is not null then
    return v_plan;
  end if;
  return public.insert_learning_day(v_uid, p_tasks);
end;
$$;

create or replace function public.get_plan(p_local_day date) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select id into v_plan from public.daily_plans
   where user_id = v_uid and local_day = p_local_day
   order by seq desc limit 1;
  if v_plan is null then
    return null;
  end if;
  return public.plan_json(v_plan);
end;
$$;

revoke all on function public.check_plan_tasks(jsonb) from public, anon, authenticated;
revoke all on function public.plan_json(uuid) from public, anon, authenticated;
revoke all on function public.insert_learning_day(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.start_learning_day(int, jsonb) from public, anon;
revoke all on function public.get_current_plan() from public, anon;
revoke all on function public.get_plan_by_seq(int) from public, anon;
revoke all on function public.list_learning_days() from public, anon;
revoke all on function public.mark_day_assessed(uuid) from public, anon;
revoke all on function public.list_plan_attempts(uuid) from public, anon;
revoke all on function public.list_seen_families() from public, anon;
grant execute on function public.start_learning_day(int, jsonb) to authenticated;
grant execute on function public.get_current_plan() to authenticated;
grant execute on function public.get_plan_by_seq(int) to authenticated;
grant execute on function public.list_learning_days() to authenticated;
grant execute on function public.mark_day_assessed(uuid) to authenticated;
grant execute on function public.list_plan_attempts(uuid) to authenticated;
grant execute on function public.list_seen_families() to authenticated;
