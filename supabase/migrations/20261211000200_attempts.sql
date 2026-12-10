-- Answer opportunities and attempts (spec 10 "opportunity identity", DEC-27).
-- Tables are select-only; writes go through security definer functions.

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_day date not null,
  task_slot_id text not null,
  attempt_ordinal int not null check (attempt_ordinal >= 1),
  item_id text not null,
  item_version int not null check (item_version >= 1),
  evidence_type text not null check (evidence_type in ('recall', 'comprehension')),
  phase text not null check (phase in ('initial', 'delayed', 'practice')),
  family_id text not null,
  sense_ids text[] not null check (cardinality(sense_ids) >= 1),
  presented_at timestamptz not null default now(),
  unique (user_id, local_day, task_slot_id, attempt_ordinal)
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null unique references public.opportunities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  operation_id uuid not null unique,
  outcome text not null check (
    outcome in ('correct', 'incorrect', 'uncertain', 'pending', 'invalid_item', 'assisted')
  ),
  confidence text null check (confidence in ('knew', 'hesitated', 'guessed')),
  aided boolean not null,
  submitted_at timestamptz not null default now()
);

alter table public.opportunities enable row level security;
alter table public.attempts enable row level security;

revoke all on public.opportunities from public, anon, authenticated, service_role;
revoke all on public.attempts from public, anon, authenticated, service_role;
grant select on public.opportunities to authenticated;
grant select on public.attempts to authenticated;

create policy opportunities_select_own on public.opportunities
  for select to authenticated using (user_id = auth.uid());
create policy attempts_select_own on public.attempts
  for select to authenticated using (user_id = auth.uid());

create function public.allocate_opportunity(
  p_task_slot_id text,
  p_attempt_ordinal int,
  p_item_id text,
  p_item_version int,
  p_evidence_type text,
  p_phase text,
  p_family_id text,
  p_sense_ids text[]
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Jerusalem')::date;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.opportunities (
    user_id, local_day, task_slot_id, attempt_ordinal, item_id, item_version,
    evidence_type, phase, family_id, sense_ids
  ) values (
    v_user, v_day, p_task_slot_id, p_attempt_ordinal, p_item_id, p_item_version,
    p_evidence_type, p_phase, p_family_id, p_sense_ids
  )
  on conflict (user_id, local_day, task_slot_id, attempt_ordinal) do nothing
  returning id into v_id;

  if v_id is null then
    select o.id into v_id
    from public.opportunities o
    where o.user_id = v_user
      and o.local_day = v_day
      and o.task_slot_id = p_task_slot_id
      and o.attempt_ordinal = p_attempt_ordinal;
  end if;

  return v_id;
end;
$$;

create function public.submit_attempt(
  p_opportunity_id uuid,
  p_operation_id uuid,
  p_outcome text,
  p_confidence text,
  p_aided boolean
) returns public.attempts
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_row public.attempts;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform 1 from public.opportunities o
  where o.id = p_opportunity_id and o.user_id = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select * into v_row from public.attempts a where a.operation_id = p_operation_id;
  if found then
    if v_row.opportunity_id = p_opportunity_id and v_row.user_id = v_user then
      return v_row;
    end if;
    raise exception 'operation_conflict' using errcode = '23505';
  end if;

  if exists (select 1 from public.attempts a where a.opportunity_id = p_opportunity_id) then
    raise exception 'already_answered' using errcode = '23505';
  end if;

  insert into public.attempts (
    opportunity_id, user_id, operation_id, outcome, confidence, aided, submitted_at
  ) values (
    p_opportunity_id, v_user, p_operation_id, p_outcome, p_confidence, p_aided, now()
  )
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.allocate_opportunity(text, int, text, int, text, text, text, text[])
  from public, anon;
grant execute on function public.allocate_opportunity(text, int, text, int, text, text, text, text[])
  to authenticated;
revoke all on function public.submit_attempt(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.submit_attempt(uuid, uuid, text, text, boolean) to authenticated;

create view public.evidence_events with (security_invoker = true) as
select
  a.id,
  a.user_id,
  s.sense_id,
  o.phase,
  o.evidence_type,
  a.outcome,
  a.confidence,
  a.aided,
  o.family_id as item_family_id,
  true as item_valid,
  a.submitted_at
from public.attempts a
join public.opportunities o on o.id = a.opportunity_id
cross join lateral unnest(o.sense_ids) as s(sense_id)
where o.phase in ('initial', 'delayed');

revoke all on public.evidence_events from public, anon;
grant select on public.evidence_events to authenticated;
