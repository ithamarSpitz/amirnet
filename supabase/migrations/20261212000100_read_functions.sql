-- Read functions: server clock and the caller's plan for one day.

create function public.server_now() returns timestamptz
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return now();
end;
$$;

create function public.get_plan(p_local_day date) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select jsonb_build_object(
           'id', p.id,
           'local_day', p.local_day,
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
              where t.plan_id = p.id and t.user_id = v_uid
           ), '[]'::jsonb)
         )
    into v_result
    from public.daily_plans p
   where p.user_id = v_uid and p.local_day = p_local_day;

  return v_result;
end;
$$;

revoke all on function public.server_now() from public, anon;
revoke all on function public.get_plan(date) from public, anon;
grant execute on function public.server_now() to authenticated;
grant execute on function public.get_plan(date) to authenticated;
