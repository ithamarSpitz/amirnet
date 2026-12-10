create table public.learner_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  exam_date date null,
  simulation_weekday smallint not null check (simulation_weekday between 0 and 6),
  reminder_time time not null,
  time_zone text not null default 'Asia/Jerusalem' check (time_zone = 'Asia/Jerusalem'),
  setup_completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.learner_settings enable row level security;

revoke all on public.learner_settings from public, anon, authenticated, service_role;
grant select on public.learner_settings to authenticated;

create policy learner_settings_select_own on public.learner_settings
  for select to authenticated using (user_id = auth.uid());

create function public.save_settings(
  p_exam_date date,
  p_simulation_weekday smallint,
  p_reminder_time time
) returns public.learner_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.learner_settings;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_simulation_weekday is null or p_reminder_time is null then
    raise exception 'missing_setting' using errcode = '22023';
  end if;
  insert into public.learner_settings
    (user_id, exam_date, simulation_weekday, reminder_time, setup_completed_at, updated_at)
  values
    (v_uid, p_exam_date, p_simulation_weekday, p_reminder_time, now(), now())
  on conflict (user_id) do update
    set exam_date = excluded.exam_date,
        simulation_weekday = excluded.simulation_weekday,
        reminder_time = excluded.reminder_time,
        updated_at = now()
  returning * into v_row;
  return v_row;
end;
$$;

revoke execute on function public.save_settings(date, smallint, time) from public, anon;
grant execute on function public.save_settings(date, smallint, time) to authenticated;
