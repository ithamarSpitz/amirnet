-- Encrypted writing drafts (DEC-18, DEC-27, spec 10).
-- Three closed tables (no grants); the only access is through the functions below.
-- Every function refuses from expires_at, using draft_now() as its only clock.

create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_slot_id text not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  unique (user_id, task_slot_id)
);

create table public.draft_keys (
  draft_id uuid primary key references public.drafts (id) on delete cascade,
  key bytea not null check (length(key) = 32)
);

create table public.draft_versions (
  draft_id uuid not null references public.drafts (id) on delete cascade,
  version int not null check (version >= 1),
  iv bytea not null check (length(iv) = 12),
  ciphertext bytea not null check (length(ciphertext) <= 65536),
  saved_at timestamptz not null,
  primary key (draft_id, version)
);

alter table public.drafts enable row level security;
alter table public.draft_keys enable row level security;
alter table public.draft_versions enable row level security;

revoke all on public.drafts from public, anon, authenticated, service_role;
revoke all on public.draft_keys from public, anon, authenticated, service_role;
revoke all on public.draft_versions from public, anon, authenticated, service_role;

-- The only clock the draft functions use; tests replace it to move time. It reads the
-- wall clock (not the transaction start), so a save that waited on a lock is checked
-- against the time it actually writes.
create function public.draft_now() returns timestamptz
language sql
volatile
security definer
set search_path = public, pg_temp
as $$ select clock_timestamp() $$;

revoke all on function public.draft_now() from public, anon, service_role;
grant execute on function public.draft_now() to authenticated;

-- Internal: checks the caller owns the draft and it has not expired.
create function public.draft_check_access(p_draft_id uuid) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_expires timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- Lock the row (purge takes it for update), then read the clock: nothing released after
  -- this check can outlive the draft's expiry by more than the rest of this transaction.
  select d.expires_at into v_expires
    from public.drafts d where d.id = p_draft_id and d.user_id = v_user
    for update; -- one lock mode everywhere: no shared-to-exclusive upgrade, no deadlock
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if public.draft_now() >= v_expires then
    raise exception 'expired' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.draft_check_access(uuid) from public, anon, authenticated, service_role;

create function public.start_draft(p_task_slot_id text)
returns table (draft_id uuid, created_at timestamptz, expires_at timestamptz, key_b64 text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_created timestamptz;
  v_expires timestamptz;
  v_now timestamptz;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_task_slot_id is null or length(p_task_slot_id) = 0 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  v_now := public.draft_now();
  insert into public.drafts as d (user_id, task_slot_id, created_at, expires_at)
    values (v_user, p_task_slot_id, v_now, v_now + interval '720 hours')
    on conflict (user_id, task_slot_id) do nothing;

  select d.id, d.created_at, d.expires_at into v_id, v_created, v_expires
    from public.drafts d where d.user_id = v_user and d.task_slot_id = p_task_slot_id
    for update;

  -- Re-read the clock after the lock: a call that waited past expiry must not get a key.
  if public.draft_now() >= v_expires then
    raise exception 'expired' using errcode = 'P0001';
  end if;

  insert into public.draft_keys (draft_id, key)
    values (
      v_id,
      decode(
        replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
        'hex'
      )
    )
    on conflict (draft_id) do nothing;

  return query
    select v_id, v_created, v_expires,
      (select encode(k.key, 'base64') from public.draft_keys k where k.draft_id = v_id);
  -- Re-check after the read (raising here discards the rows already queued).
  if public.draft_now() >= (select d.expires_at from public.drafts d where d.id = v_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
end;
$$;

create function public.get_draft_key(p_draft_id uuid) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
begin
  perform public.draft_check_access(p_draft_id);
  select encode(k.key, 'base64') into v_key
    from public.draft_keys k where k.draft_id = p_draft_id;
  -- Re-check after the read: a fetch that stalled past expiry releases nothing.
  if public.draft_now() >= (select d.expires_at from public.drafts d where d.id = p_draft_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
  return v_key;
end;
$$;

create function public.save_draft_version(
  p_draft_id uuid,
  p_version int,
  p_iv_b64 text,
  p_ciphertext_b64 text
) returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_iv bytea;
  v_ct bytea;
  v_latest int;
  v_saved timestamptz;
begin
  perform public.draft_check_access(p_draft_id);

  begin
    v_iv := decode(p_iv_b64, 'base64');
    v_ct := decode(p_ciphertext_b64, 'base64');
  exception when others then
    raise exception 'invalid_input' using errcode = '22023';
  end;
  if v_iv is null or v_ct is null or p_version is null
     or length(v_iv) <> 12 or length(v_ct) < 16 or length(v_ct) > 65536 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  -- Serialise concurrent saves for this draft, then re-check expiry after the lock wait.
  perform 1 from public.drafts d where d.id = p_draft_id for update;
  if public.draft_now() >= (select d.expires_at from public.drafts d where d.id = p_draft_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
  select coalesce(max(v.version), 0) into v_latest
    from public.draft_versions v where v.draft_id = p_draft_id;
  if p_version <> v_latest + 1 then
    raise exception 'version_conflict' using errcode = '40001';
  end if;

  v_saved := public.draft_now();
  if v_saved >= (select d.expires_at from public.drafts d where d.id = p_draft_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
  insert into public.draft_versions (draft_id, version, iv, ciphertext, saved_at)
    values (p_draft_id, p_version, v_iv, v_ct, v_saved);
  -- The insert may have waited on a table lock; a save that finishes after expiry is
  -- undone (raising rolls the insert back), so success is never reported past expiry.
  if public.draft_now() >= (select d.expires_at from public.drafts d where d.id = p_draft_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
  return v_saved;
end;
$$;

create function public.get_draft(p_draft_id uuid)
returns table (version int, iv_b64 text, ciphertext_b64 text, saved_at timestamptz, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  perform public.draft_check_access(p_draft_id);
  return query
    select v.version, encode(v.iv, 'base64'), translate(encode(v.ciphertext, 'base64'), E'\n', ''),
           v.saved_at, d.expires_at
      from public.draft_versions v
      join public.drafts d on d.id = v.draft_id
     where v.draft_id = p_draft_id
     order by v.version desc
     limit 1;
  -- Re-check after the read (raising here discards the rows already queued).
  if public.draft_now() >= (select d.expires_at from public.drafts d where d.id = p_draft_id) then
    raise exception 'expired' using errcode = 'P0001';
  end if;
end;
$$;

create function public.list_drafts()
returns table (draft_id uuid, task_slot_id text, created_at timestamptz, expires_at timestamptz, latest_version int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return query
    select d.id, d.task_slot_id, d.created_at, d.expires_at,
           (select max(v.version) from public.draft_versions v where v.draft_id = d.id)
      from public.drafts d
     where d.user_id = v_user and public.draft_now() < d.expires_at
     order by d.created_at, d.id;
end;
$$;

create function public.purge_expired_drafts() returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int;
  v_cut timestamptz;
begin
  -- Hard-delete the key and every ciphertext version, but keep the draft row as a
  -- tombstone: its slot identity stays, so the same slot can never start a fresh 30 days.
  -- Every draft function locks the draft row first, so locking the expired rows here
  -- waits for any save in flight; once locked, no new version or key can appear.
  -- Returns the number of drafts whose key and text were deleted.
  v_cut := public.draft_now();
  perform 1 from public.drafts d where d.expires_at <= v_cut for update;
  delete from public.draft_versions v
    using public.drafts d where v.draft_id = d.id and d.expires_at <= v_cut;
  delete from public.draft_keys k
    using public.drafts d where k.draft_id = d.id and d.expires_at <= v_cut;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.start_draft(text) from public, anon, service_role;
revoke all on function public.get_draft_key(uuid) from public, anon, service_role;
revoke all on function public.save_draft_version(uuid, int, text, text) from public, anon, service_role;
revoke all on function public.get_draft(uuid) from public, anon, service_role;
revoke all on function public.list_drafts() from public, anon, service_role;
revoke all on function public.purge_expired_drafts() from public, anon, authenticated, service_role;
grant execute on function public.start_draft(text) to authenticated;
grant execute on function public.get_draft_key(uuid) to authenticated;
grant execute on function public.save_draft_version(uuid, int, text, text) to authenticated;
grant execute on function public.get_draft(uuid) to authenticated;
grant execute on function public.list_drafts() to authenticated;
