-- Country unlocks: append-only server copy of the sprint 1 gate log.
create table public.country_unlocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  country_id text not null
    check (country_id in ('switzerland', 'england', 'italy', 'japan')),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, country_id)
);

alter table public.country_unlocks enable row level security;

revoke all on public.country_unlocks from public, anon, authenticated, service_role;
grant select on public.country_unlocks to authenticated;

create policy country_unlocks_select_own on public.country_unlocks
  for select to authenticated using (user_id = auth.uid());

create function public.country_unlocks_block_update() returns trigger
language plpgsql as $$
begin
  raise exception 'unlock_log_append_only' using errcode = 'P0001';
end;
$$;

create trigger country_unlocks_append_only
  before update on public.country_unlocks
  for each row execute function public.country_unlocks_block_update();

create function public.record_unlock(p_country_id text)
returns public.country_unlocks
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.country_unlocks;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.country_unlocks (user_id, country_id, unlocked_at)
  values (v_uid, p_country_id, now())
  on conflict (user_id, country_id) do nothing
  returning * into v_row;

  if v_row.user_id is null then
    select * into v_row from public.country_unlocks
    where user_id = v_uid and country_id = p_country_id;
  end if;

  return v_row;
end;
$$;

revoke all on function public.record_unlock(text) from public, anon;
grant execute on function public.record_unlock(text) to authenticated;
