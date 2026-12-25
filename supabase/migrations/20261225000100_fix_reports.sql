-- Fix page: a learner's bug report or edit suggestion is its own chat with a status.
-- Learners read their own rows (RLS) and write only through the security definer functions
-- below. The team writes with the service role (bypasses RLS) or team_post_fix_message().

create table public.fix_reports (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bug', 'suggestion')),
  body text not null check (length(btrim(body)) > 0 and char_length(body) <= 4000),
  screenshot_path text,
  status text not null default 'new' check (
    status in ('new', 'explained', 'proposed', 'approved', 'in_progress', 'done')
  ),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  owner_seen_at timestamptz
);

create index fix_reports_owner_created_idx on public.fix_reports (owner, created_at desc);

create table public.fix_messages (
  id uuid primary key default gen_random_uuid(),
  -- Tie-breaker: messages written in one transaction share nothing else in order.
  seq bigint generated always as identity,
  report_id uuid not null references public.fix_reports (id) on delete cascade,
  author text not null check (author in ('learner', 'team')),
  kind text not null check (kind in ('comment', 'reply', 'proposal', 'approval', 'status')),
  body text not null default '' check (char_length(body) <= 4000),
  image_path text,
  created_at timestamptz not null default clock_timestamp(),
  check (
    (author = 'learner' and kind in ('comment', 'approval'))
    or (author = 'team' and kind in ('reply', 'proposal', 'status'))
  )
);

create index fix_messages_report_idx on public.fix_messages (report_id, created_at, seq);

alter table public.fix_reports enable row level security;
alter table public.fix_messages enable row level security;

revoke all on public.fix_reports from public, anon, authenticated, service_role;
revoke all on public.fix_messages from public, anon, authenticated, service_role;
grant select on public.fix_reports to authenticated;
grant select on public.fix_messages to authenticated;
grant all on public.fix_reports to service_role;
grant all on public.fix_messages to service_role;

create policy fix_reports_owner_select on public.fix_reports
  for select to authenticated
  using (owner = auth.uid());

create policy fix_messages_owner_select on public.fix_messages
  for select to authenticated
  using (exists (
    select 1 from public.fix_reports r
     where r.id = fix_messages.report_id and r.owner = auth.uid()
  ));

-- Learner: new report. The screenshot, if any, must sit under the caller's own prefix.
create function public.submit_fix_report(
  p_kind text,
  p_body text,
  p_screenshot_path text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind is null or p_kind not in ('bug', 'suggestion')
     or p_body is null or length(btrim(p_body)) = 0 or char_length(p_body) > 4000
     or (p_screenshot_path is not null
         and (left(p_screenshot_path, length(v_user::text) + 1) <> v_user::text || '/'
              or position('..' in p_screenshot_path) > 0)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into public.fix_reports (owner, kind, body, screenshot_path)
  values (v_user, p_kind, p_body, p_screenshot_path)
  returning id into v_id;
  return v_id;
end;
$$;

-- Learner: a comment (text and/or one image) on their own report. Never changes the status.
create function public.add_fix_comment(
  p_report_id uuid,
  p_body text,
  p_image_path text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_body is null or char_length(p_body) > 4000
     or (length(btrim(p_body)) = 0 and p_image_path is null)
     or (p_image_path is not null
         and (left(p_image_path, length(v_user::text) + 1) <> v_user::text || '/'
              or position('..' in p_image_path) > 0)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  perform 1 from public.fix_reports r where r.id = p_report_id and r.owner = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.fix_messages (report_id, author, kind, body, image_path)
  values (p_report_id, 'learner', 'comment', p_body, p_image_path)
  returning id into v_id;
  update public.fix_reports set updated_at = clock_timestamp() where id = p_report_id;
  return v_id;
end;
$$;

-- Learner: approve the proposal. Only from `proposed`; adds an approval message.
create function public.approve_fix_proposal(p_report_id uuid) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_status text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select r.status into v_status from public.fix_reports r
   where r.id = p_report_id and r.owner = v_user
   for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'proposed' then
    raise exception 'not_proposed' using errcode = 'P0001';
  end if;
  insert into public.fix_messages (report_id, author, kind)
  values (p_report_id, 'learner', 'approval');
  update public.fix_reports
     set status = 'approved', updated_at = clock_timestamp()
   where id = p_report_id;
end;
$$;

-- Learner: the thread was opened now (clears the unread badge for it).
create function public.mark_fix_seen(p_report_id uuid) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.fix_reports set owner_seen_at = clock_timestamp()
   where id = p_report_id and owner = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Learner: number of reports with a team message they have not seen yet.
create function public.fix_unread_count() returns int
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return (
    select count(*)::int from public.fix_reports r
     where r.owner = v_user
       and exists (
         select 1 from public.fix_messages m
          where m.report_id = r.id and m.author = 'team'
            and m.created_at > coalesce(r.owner_seen_at, r.created_at)
       )
  );
end;
$$;

-- Team (service role only): post a message and optionally set the status, atomically.
create function public.team_post_fix_message(
  p_report_id uuid,
  p_kind text,
  p_body text,
  p_image_path text,
  p_new_status text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
  v_id uuid;
begin
  if p_kind is null or p_kind not in ('reply', 'proposal', 'status')
     or p_body is null or char_length(p_body) > 4000
     or (p_new_status is not null and p_new_status not in (
       'new', 'explained', 'proposed', 'approved', 'in_progress', 'done')) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select r.owner into v_owner from public.fix_reports r where r.id = p_report_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_image_path is not null
     and (left(p_image_path, length(v_owner::text) + 1) <> v_owner::text || '/'
          or position('..' in p_image_path) > 0) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into public.fix_messages (report_id, author, kind, body, image_path)
  values (p_report_id, 'team', p_kind, p_body, p_image_path)
  returning id into v_id;
  update public.fix_reports
     set status = coalesce(p_new_status, status), updated_at = clock_timestamp()
   where id = p_report_id;
  return v_id;
end;
$$;

revoke all on function public.submit_fix_report(text, text, text) from public, anon, service_role;
revoke all on function public.add_fix_comment(uuid, text, text) from public, anon, service_role;
revoke all on function public.approve_fix_proposal(uuid) from public, anon, service_role;
revoke all on function public.mark_fix_seen(uuid) from public, anon, service_role;
revoke all on function public.fix_unread_count() from public, anon, service_role;
revoke all on function public.team_post_fix_message(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_fix_report(text, text, text) to authenticated;
grant execute on function public.add_fix_comment(uuid, text, text) to authenticated;
grant execute on function public.approve_fix_proposal(uuid) to authenticated;
grant execute on function public.mark_fix_seen(uuid) to authenticated;
grant execute on function public.fix_unread_count() to authenticated;
grant execute on function public.team_post_fix_message(uuid, text, text, text, text) to service_role;

-- Private bucket for screenshots and mockups: <uid>/<report-or-upload-id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fix-reports', 'fix-reports', false, 5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict do nothing;

-- A learner uploads under, and reads from, their own uid folder. Team images are stored
-- there too, so the same read policy lets the learner see them. Anon: no policy. Service
-- role bypasses RLS.
create policy fix_reports_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fix-reports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy fix_reports_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fix-reports'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
