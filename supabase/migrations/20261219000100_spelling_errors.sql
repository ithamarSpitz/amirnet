-- Spelling-error categories (DEC-35 item 05).
-- Per wrong typed answer we keep only non-reconstructive categories, never answer text or
-- letters. The per-word row lives 30 days (720 hours after the attempt); after that only
-- per-learning-day counts remain, which cannot be tied to a word, sense or order in a day.
-- Both tables are closed (no grants); all access goes through the functions below.

create table public.spelling_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  opportunity_id uuid not null unique references public.opportunities (id) on delete cascade,
  sense_id text not null,
  plan_id uuid not null references public.daily_plans (id) on delete cascade,
  source text not null check (source in ('study', 'spell_practice', 'spell_transfer')),
  aided boolean not null,
  categories text[] not null check (
    cardinality(categories) >= 1
    and categories <@ array[
      'double_missing', 'double_extra', 'ie_ei', 'vowel', 'silent_letter', 'ending_suffix',
      'consonant_sound', 'phonetic', 'transposition', 'keyboard_slip', 'other'
    ]::text[]
  ),
  typo boolean not null,
  created_at timestamptz not null
);

create index spelling_errors_user_created_idx on public.spelling_errors (user_id, created_at);

create table public.spelling_error_counts (
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.daily_plans (id) on delete cascade,
  source text not null check (source in ('study', 'spell_practice', 'spell_transfer')),
  aided boolean not null,
  typo boolean not null,
  category text not null check (category in (
    'all', 'double_missing', 'double_extra', 'ie_ei', 'vowel', 'silent_letter', 'ending_suffix',
    'consonant_sound', 'phonetic', 'transposition', 'keyboard_slip', 'other'
  )),
  n int not null check (n >= 1),
  primary key (user_id, plan_id, source, aided, typo, category)
);

alter table public.spelling_errors enable row level security;
alter table public.spelling_error_counts enable row level security;
revoke all on public.spelling_errors from public, anon, authenticated, service_role;
revoke all on public.spelling_error_counts from public, anon, authenticated, service_role;

-- The only clock these functions use; tests replace it to move time.
create function public.spelling_now() returns timestamptz
language sql
volatile
security definer
set search_path = public, pg_temp
as $$ select clock_timestamp() $$;

revoke all on function public.spelling_now() from public, anon, authenticated, service_role;

-- Internal: per-learning-day counts for rows that have expired (all learners when p_user is
-- null). `all` counts rows; every other category counts the rows containing it.
create function public.spelling_expired_counts(p_user uuid, p_cut timestamptz)
returns table (user_id uuid, plan_id uuid, source text, aided boolean, typo boolean,
               category text, n bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with e as (
    select * from public.spelling_errors s
     where s.created_at + interval '720 hours' <= p_cut
       and (p_user is null or s.user_id = p_user)
  )
  select e.user_id, e.plan_id, e.source, e.aided, e.typo, 'all'::text, count(*)
    from e group by 1, 2, 3, 4, 5
  union all
  select e.user_id, e.plan_id, e.source, e.aided, e.typo, c.category, count(*)
    from e cross join lateral (select distinct x as category from unnest(e.categories) x) c
   group by 1, 2, 3, 4, 5, 6
$$;

revoke all on function public.spelling_expired_counts(uuid, timestamptz)
  from public, anon, authenticated, service_role;

create function public.record_spelling_error(
  p_opportunity_id uuid,
  p_categories text[],
  p_typo boolean
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_opp public.opportunities;
  v_att public.attempts;
  v_head text;
  v_plan uuid;
  v_source text;
  v_cats text[];
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_typo is null or p_categories is null or cardinality(p_categories) < 1
     or array_position(p_categories, null) is not null
     or not (p_categories <@ array[
       'double_missing', 'double_extra', 'ie_ei', 'vowel', 'silent_letter', 'ending_suffix',
       'consonant_sound', 'phonetic', 'transposition', 'keyboard_slip', 'other'
     ]::text[]) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  select * into v_opp from public.opportunities o
   where o.id = p_opportunity_id and o.user_id = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into v_att from public.attempts a where a.opportunity_id = v_opp.id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_att.outcome <> 'incorrect' or v_opp.evidence_type <> 'recall' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  if position(':' in v_opp.task_slot_id) = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_head := split_part(v_opp.task_slot_id, ':', 1);
  if v_head !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select p.id into v_plan from public.daily_plans p
   where p.id = v_head::uuid and p.user_id = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if public.spelling_now() >= v_att.submitted_at + interval '720 hours' then
    raise exception 'expired' using errcode = 'P0001';
  end if;

  v_source := case
    when starts_with(v_opp.item_id, 'gen:spell-practice:') then 'spell_practice'
    when starts_with(v_opp.item_id, 'gen:spell-transfer:') then 'spell_transfer'
    else 'study'
  end;
  select coalesce(array_agg(distinct c order by c), '{}') into v_cats from unnest(p_categories) c;

  insert into public.spelling_errors (
    user_id, opportunity_id, sense_id, plan_id, source, aided, categories, typo, created_at
  ) values (
    v_user, v_opp.id, v_opp.sense_ids[1], v_plan, v_source, v_att.aided, v_cats, p_typo,
    v_att.submitted_at
  )
  on conflict (opportunity_id) do nothing;
end;
$$;

create function public.list_spelling_errors() returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_cut timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  v_cut := public.spelling_now();
  return jsonb_build_object(
    'recent', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'opportunityId', s.opportunity_id,
                 'senseId', s.sense_id,
                 'planId', s.plan_id,
                 'localDay', p.local_day,
                 'source', s.source,
                 'aided', s.aided,
                 'categories', to_jsonb(s.categories),
                 'typo', s.typo
               ) order by p.seq, s.id)
        from public.spelling_errors s
        join public.daily_plans p on p.id = s.plan_id
       where s.user_id = v_user
         and s.created_at + interval '720 hours' > v_cut
    ), '[]'::jsonb),
    'counts', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'planId', u.plan_id,
                 'source', u.source,
                 'aided', u.aided,
                 'typo', u.typo,
                 'category', u.category,
                 'n', u.n
               ) order by u.seq, u.source, u.aided, u.typo, u.category)
        from (
          select m.plan_id, p.seq, m.source, m.aided, m.typo, m.category, sum(m.n)::int as n
            from (
              select c.plan_id, c.source, c.aided, c.typo, c.category, c.n::bigint
                from public.spelling_error_counts c where c.user_id = v_user
              union all
              select x.plan_id, x.source, x.aided, x.typo, x.category, x.n
                from public.spelling_expired_counts(v_user, v_cut) x
            ) m
            join public.daily_plans p on p.id = m.plan_id
           group by m.plan_id, p.seq, m.source, m.aided, m.typo, m.category
        ) u
    ), '[]'::jsonb)
  );
end;
$$;

create function public.purge_spelling_details() returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cut timestamptz := public.spelling_now();
  v_count int;
begin
  -- One statement: expired rows are folded into the counts and deleted together.
  with gone as (
    delete from public.spelling_errors s
     where s.created_at + interval '720 hours' <= v_cut
    returning s.user_id, s.plan_id, s.source, s.aided, s.typo, s.categories
  ),
  agg as (
    select g.user_id, g.plan_id, g.source, g.aided, g.typo, 'all'::text as category,
           count(*) as n
      from gone g group by 1, 2, 3, 4, 5
    union all
    select g.user_id, g.plan_id, g.source, g.aided, g.typo, c.category, count(*)
      from gone g cross join lateral (select distinct x as category from unnest(g.categories) x) c
     group by 1, 2, 3, 4, 5, 6
  ),
  ins as (
    insert into public.spelling_error_counts as t (user_id, plan_id, source, aided, typo, category, n)
    select a.user_id, a.plan_id, a.source, a.aided, a.typo, a.category, a.n from agg a
    on conflict (user_id, plan_id, source, aided, typo, category)
      do update set n = t.n + excluded.n
    returning 1
  )
  select (select count(*) from gone)::int into v_count from (select count(*) from ins) i;
  return v_count;
end;
$$;

revoke all on function public.record_spelling_error(uuid, text[], boolean) from public, anon, service_role;
revoke all on function public.list_spelling_errors() from public, anon, service_role;
revoke all on function public.purge_spelling_details() from public, anon, authenticated, service_role;
grant execute on function public.record_spelling_error(uuid, text[], boolean) to authenticated;
grant execute on function public.list_spelling_errors() to authenticated;

-- Plan task kinds for the two spelling practice tasks (the planner adds them later).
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
  'day_assessment',
  'spelling_practice',
  'spelling_transfer'
));

-- Each item also carries its opportunity id.
create or replace function public.list_plan_attempts(p_plan_id uuid) returns jsonb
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
               'opportunity_id', o.id,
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
