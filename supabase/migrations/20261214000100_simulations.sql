-- Simulation sessions (DEC-31, DEC-27, spec 08).
-- Server deadline per section from sim_now(); answers refused after it; an exposed
-- section is never offered again. Tables are select-only under RLS; writes go
-- through the security definer functions below.

create table public.simulation_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('practice', 'readiness')),
  profile_id text not null,
  profile_version int not null,
  bank_version int not null,
  algorithm text not null,
  started_at timestamptz not null,
  finished_at timestamptz null,
  status text not null check (status in ('active', 'finished', 'abandoned')),
  paused_at timestamptz null,
  paused_remaining_ms int null,
  disqualified text[] not null default '{}'
);

create unique index simulation_sessions_one_active
  on public.simulation_sessions (user_id) where status = 'active';

create table public.simulation_sections (
  session_id uuid not null references public.simulation_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position int not null check (position between 1 and 6),
  section_id text not null,
  section_type text not null,
  level smallint not null check (level between 1 and 3),
  minutes int not null check (minutes between 1 and 60),
  opened_at timestamptz not null,
  deadline_at timestamptz not null,
  closed_at timestamptz null,
  close_reason text null check (close_reason in ('answered', 'expired')),
  primary key (session_id, position)
);

create table public.simulation_answers (
  session_id uuid not null references public.simulation_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position int not null,
  question_id text not null,
  choice smallint null check (choice between 0 and 3),
  outcome text null check (outcome in ('correct', 'incorrect')),
  flagged boolean not null default false,
  saved_at timestamptz not null,
  primary key (session_id, question_id),
  foreign key (session_id, position)
    references public.simulation_sections (session_id, position) on delete cascade
);

create table public.simulation_exposures (
  user_id uuid not null references auth.users (id) on delete cascade,
  section_id text not null,
  session_id uuid not null references public.simulation_sessions (id) on delete cascade,
  exposed_at timestamptz not null,
  primary key (user_id, section_id)
);

alter table public.simulation_sessions enable row level security;
alter table public.simulation_sections enable row level security;
alter table public.simulation_answers enable row level security;
alter table public.simulation_exposures enable row level security;

revoke all on public.simulation_sessions from public, anon, authenticated, service_role;
revoke all on public.simulation_sections from public, anon, authenticated, service_role;
revoke all on public.simulation_answers from public, anon, authenticated, service_role;
revoke all on public.simulation_exposures from public, anon, authenticated, service_role;
grant select on public.simulation_sessions to authenticated;
grant select on public.simulation_sections to authenticated;
grant select on public.simulation_answers to authenticated;
grant select on public.simulation_exposures to authenticated;

create policy simulation_sessions_select_own on public.simulation_sessions
  for select to authenticated using (user_id = auth.uid());
create policy simulation_sections_select_own on public.simulation_sections
  for select to authenticated using (user_id = auth.uid());
create policy simulation_answers_select_own on public.simulation_answers
  for select to authenticated using (user_id = auth.uid());
create policy simulation_exposures_select_own on public.simulation_exposures
  for select to authenticated using (user_id = auth.uid());

-- The only clock the simulation functions use; tests replace it to move time.
create function public.sim_now() returns timestamptz
language sql
stable
security definer
set search_path = public, pg_temp
as $$ select now() $$;

revoke all on function public.sim_now() from public, anon, service_role;
grant execute on function public.sim_now() to authenticated;

-- Internal: returns the caller's session row (locked), or raises.
create function public.sim_load(p_session_id uuid)
returns public.simulation_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_s public.simulation_sessions;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_s from public.simulation_sessions s
    where s.id = p_session_id and s.user_id = v_user for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_s;
end;
$$;

revoke all on function public.sim_load(uuid) from public, anon, authenticated, service_role;

create function public.start_simulation(
  p_mode text,
  p_profile_id text,
  p_profile_version int,
  p_bank_version int,
  p_algorithm text
) returns table (session_id uuid, started_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_now timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.simulation_sessions s
               where s.user_id = v_user and s.status = 'active') then
    raise exception 'active_exists' using errcode = 'P0001';
  end if;
  if p_mode is null or p_mode not in ('practice', 'readiness')
     or p_profile_id is null or length(p_profile_id) = 0
     or p_profile_version is null or p_bank_version is null
     or p_algorithm is null or length(p_algorithm) = 0 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  v_now := public.sim_now();
  begin
    insert into public.simulation_sessions
      (user_id, mode, profile_id, profile_version, bank_version, algorithm, started_at, status)
      values (v_user, p_mode, p_profile_id, p_profile_version, p_bank_version, p_algorithm,
              v_now, 'active')
      returning id into v_id;
  exception when unique_violation then
    -- A concurrent start won the one-active-session index.
    raise exception 'active_exists' using errcode = 'P0001';
  end;
  return query select v_id, v_now;
end;
$$;

create function public.open_section(
  p_session_id uuid,
  p_position int,
  p_section_id text,
  p_section_type text,
  p_level int,
  p_minutes int
) returns table (opened_at timestamptz, deadline_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_s public.simulation_sessions;
  v_now timestamptz;
  v_prev public.simulation_sections;
  v_deadline timestamptz;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' or v_s.paused_at is not null then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if p_position is null or p_position not between 1 and 6
     or p_section_id is null or length(p_section_id) = 0
     or p_section_type is null or length(p_section_type) = 0
     or p_level is null or p_level not between 1 and 3
     or p_minutes is null or p_minutes not between 1 and 60 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if v_s.paused_at is not null then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  v_now := public.sim_now();

  if exists (select 1 from public.simulation_sections x
               where x.session_id = p_session_id and x.position = p_position) then
    raise exception 'out_of_order' using errcode = 'P0001';
  end if;
  if p_position > 1 then
    select * into v_prev from public.simulation_sections x
      where x.session_id = p_session_id and x.position = p_position - 1;
    if not found then
      raise exception 'out_of_order' using errcode = 'P0001';
    end if;
    if v_prev.closed_at is null then
      if v_now >= v_prev.deadline_at then
        update public.simulation_sections x
           set closed_at = v_now, close_reason = 'expired'
         where x.session_id = p_session_id and x.position = v_prev.position;
      else
        raise exception 'out_of_order' using errcode = 'P0001';
      end if;
    end if;
  end if;

  if exists (select 1 from public.simulation_exposures e
               where e.user_id = v_s.user_id and e.section_id = p_section_id) then
    raise exception 'exposed' using errcode = 'P0001';
  end if;

  v_deadline := v_now + make_interval(mins => p_minutes);
  insert into public.simulation_sections
    (session_id, user_id, position, section_id, section_type, level, minutes,
     opened_at, deadline_at)
    values (p_session_id, v_s.user_id, p_position, p_section_id, p_section_type,
            p_level, p_minutes, v_now, v_deadline);
  insert into public.simulation_exposures (user_id, section_id, session_id, exposed_at)
    values (v_s.user_id, p_section_id, p_session_id, v_now);
  return query select v_now, v_deadline;
end;
$$;

create function public.save_sim_answer(
  p_session_id uuid,
  p_position int,
  p_question_id text,
  p_choice int,
  p_outcome text,
  p_flagged boolean
) returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
  v_sec public.simulation_sections;
  v_now timestamptz;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if v_s.paused_at is not null then
    raise exception 'section_closed' using errcode = 'P0001';
  end if;
  if p_position is null or p_position not between 1 and 6
     or p_question_id is null or length(p_question_id) = 0
     or p_flagged is null
     or (p_choice is null) <> (p_outcome is null)
     or (p_choice is not null and p_choice not between 0 and 3)
     or (p_outcome is not null and p_outcome not in ('correct', 'incorrect')) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select * into v_sec from public.simulation_sections x
    where x.session_id = p_session_id and x.position = p_position;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_now := public.sim_now();
  if v_s.paused_at is not null or v_sec.closed_at is not null
     or v_now >= v_sec.deadline_at then
    raise exception 'section_closed' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.simulation_answers a
               where a.session_id = p_session_id and a.question_id = p_question_id
                 and a.position <> p_position) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into public.simulation_answers
    (session_id, user_id, position, question_id, choice, outcome, flagged, saved_at)
    values (p_session_id, v_s.user_id, p_position, p_question_id, p_choice, p_outcome,
            p_flagged, v_now)
    on conflict (session_id, question_id) do update
      -- A flag-only save (null choice) keeps the answer already saved.
      set choice = coalesce(excluded.choice, simulation_answers.choice),
          outcome = coalesce(excluded.outcome, simulation_answers.outcome),
          flagged = excluded.flagged, saved_at = excluded.saved_at;
  return v_now;
end;
$$;

create function public.close_section(p_session_id uuid, p_position int)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
  v_sec public.simulation_sections;
  v_now timestamptz;
  v_reason text;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' or v_s.paused_at is not null then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if p_position is null or p_position not between 1 and 6 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select * into v_sec from public.simulation_sections x
    where x.session_id = p_session_id and x.position = p_position;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_sec.closed_at is not null then
    return v_sec.close_reason;
  end if;
  v_now := public.sim_now();
  v_reason := case when v_now >= v_sec.deadline_at then 'expired' else 'answered' end;
  update public.simulation_sections x
     set closed_at = v_now, close_reason = v_reason
   where x.session_id = p_session_id and x.position = p_position;
  return v_reason;
end;
$$;

create function public.pause_simulation(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
  v_now timestamptz;
  v_deadline timestamptz;
  v_remaining int;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if v_s.paused_at is not null then
    return;
  end if;
  v_now := public.sim_now();
  select x.deadline_at into v_deadline from public.simulation_sections x
    where x.session_id = p_session_id and x.closed_at is null
    order by x.position desc limit 1;
  if v_deadline is not null then
    v_remaining := greatest(0, floor(extract(epoch from (v_deadline - v_now)) * 1000))::int;
  end if;
  update public.simulation_sessions s
     set paused_at = v_now,
         paused_remaining_ms = v_remaining,
         disqualified = case
           when s.mode = 'readiness' and not ('pause' = any (s.disqualified))
             then array_append(s.disqualified, 'pause')
           else s.disqualified end
   where s.id = p_session_id;
end;
$$;

create function public.resume_simulation(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
  v_now timestamptz;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if v_s.paused_at is null then
    return;
  end if;
  v_now := public.sim_now();
  if v_s.paused_remaining_ms is not null then
    update public.simulation_sections x
       set deadline_at = v_now + make_interval(secs => v_s.paused_remaining_ms / 1000.0)
     where x.session_id = p_session_id and x.closed_at is null;
  end if;
  update public.simulation_sessions s
     set paused_at = null, paused_remaining_ms = null
   where s.id = p_session_id;
end;
$$;

create function public.disqualify_simulation(p_session_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if p_reason is null
     or p_reason not in ('network_loss', 'device', 'aid', 'exposure', 'pause') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if not (p_reason = any (v_s.disqualified)) then
    update public.simulation_sessions s
       set disqualified = array_append(s.disqualified, p_reason)
     where s.id = p_session_id;
  end if;
end;
$$;

create function public.finish_simulation(p_session_id uuid, p_abandon boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s public.simulation_sessions;
  v_now timestamptz;
  v_closed int;
begin
  v_s := public.sim_load(p_session_id);
  if v_s.status <> 'active' then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if p_abandon is null then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  v_now := public.sim_now();
  if not p_abandon then
    -- Position 6 past its deadline closes as expired, also when it ran out before a pause.
    update public.simulation_sections x
       set closed_at = coalesce(least(v_s.paused_at, v_now), v_now), close_reason = 'expired'
     where x.session_id = p_session_id and x.position = 6
       and x.closed_at is null
       and x.deadline_at <= coalesce(v_s.paused_at, v_now);
    select count(*) into v_closed from public.simulation_sections x
      where x.session_id = p_session_id and x.closed_at is not null;
    if v_closed < 6 then
      raise exception 'out_of_order' using errcode = 'P0001';
    end if;
  end if;
  update public.simulation_sessions s
     set finished_at = v_now,
         status = case when p_abandon then 'abandoned' else 'finished' end,
         paused_at = null,
         paused_remaining_ms = null
   where s.id = p_session_id;
end;
$$;

revoke all on function public.start_simulation(text, text, int, int, text) from public, anon, service_role;
revoke all on function public.open_section(uuid, int, text, text, int, int) from public, anon, service_role;
revoke all on function public.save_sim_answer(uuid, int, text, int, text, boolean) from public, anon, service_role;
revoke all on function public.close_section(uuid, int) from public, anon, service_role;
revoke all on function public.pause_simulation(uuid) from public, anon, service_role;
revoke all on function public.resume_simulation(uuid) from public, anon, service_role;
revoke all on function public.disqualify_simulation(uuid, text) from public, anon, service_role;
revoke all on function public.finish_simulation(uuid, boolean) from public, anon, service_role;
grant execute on function public.start_simulation(text, text, int, int, text) to authenticated;
grant execute on function public.open_section(uuid, int, text, text, int, int) to authenticated;
grant execute on function public.save_sim_answer(uuid, int, text, int, text, boolean) to authenticated;
grant execute on function public.close_section(uuid, int) to authenticated;
grant execute on function public.pause_simulation(uuid) to authenticated;
grant execute on function public.resume_simulation(uuid) to authenticated;
grant execute on function public.disqualify_simulation(uuid, text) to authenticated;
grant execute on function public.finish_simulation(uuid, boolean) to authenticated;
