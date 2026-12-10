-- Daily plans: one immutable plan per learner and Israel study day (DEC-23).
-- Writes only through security definer functions (DEC-27).

create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_day date not null,
  created_at timestamptz not null default now(),
  unique (user_id, local_day)
);

create table public.plan_tasks (
  plan_id uuid not null references public.daily_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id text not null,
  position int not null check (position >= 1),
  kind text not null check (kind in (
    'prior_learner_action',
    'due_review',
    'matured_assigned_check',
    'assigned_replacement',
    'unassigned_new_skill',
    'unassigned_new_sense',
    'simulation_obligation'
  )),
  minutes int not null check (minutes >= 0),
  status text not null default 'pending' check (status in ('pending', 'done')),
  completed_at timestamptz null,
  primary key (plan_id, task_id),
  unique (plan_id, position)
);

alter table public.daily_plans enable row level security;
alter table public.plan_tasks enable row level security;

revoke all on public.daily_plans from public, anon, authenticated, service_role;
revoke all on public.plan_tasks from public, anon, authenticated, service_role;
grant select on public.daily_plans to authenticated;
grant select on public.plan_tasks to authenticated;

create policy daily_plans_owner_select on public.daily_plans
  for select to authenticated using (user_id = auth.uid());
create policy plan_tasks_owner_select on public.plan_tasks
  for select to authenticated using (user_id = auth.uid());

create function public.save_daily_plan(p_tasks jsonb) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_plan uuid;
  v_elem jsonb;
  v_min jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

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

  select id into v_plan from public.daily_plans
   where user_id = v_uid and local_day = v_day;
  if v_plan is not null then
    return v_plan;
  end if;

  insert into public.daily_plans (user_id, local_day)
  values (v_uid, v_day)
  on conflict (user_id, local_day) do nothing
  returning id into v_plan;

  if v_plan is null then
    -- A concurrent call saved first; keep its plan.
    select id into v_plan from public.daily_plans
     where user_id = v_uid and local_day = v_day;
    return v_plan;
  end if;

  insert into public.plan_tasks (plan_id, user_id, task_id, position, kind, minutes)
  select v_plan, v_uid, t.value ->> 'id', t.ord::int, t.value ->> 'kind',
         (t.value ->> 'minutes')::numeric::int
    from jsonb_array_elements(p_tasks) with ordinality as t(value, ord);

  return v_plan;
end;
$$;

create function public.complete_plan_task(p_plan_id uuid, p_task_id text) returns void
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

  perform 1 from public.plan_tasks
   where plan_id = p_plan_id and task_id = p_task_id and user_id = v_uid
   for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.plan_tasks
     set status = 'done', completed_at = now()
   where plan_id = p_plan_id and task_id = p_task_id and user_id = v_uid
     and status = 'pending';
end;
$$;

revoke all on function public.save_daily_plan(jsonb) from public, anon;
revoke all on function public.complete_plan_task(uuid, text) from public, anon;
grant execute on function public.save_daily_plan(jsonb) to authenticated;
grant execute on function public.complete_plan_task(uuid, text) to authenticated;
