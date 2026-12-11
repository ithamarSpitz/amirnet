---
id: S06-T1
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261213000100_drafts.sql
  - src/db/drafts.test.ts
  - docs/GO-LIVE.md
  - src/db/security.test.ts
context:
  - architecture
  - decisions
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:migrations
  - npm run check:hebrew
---

# Goal

The database keeps encrypted writing drafts with a per-draft key. Owners can reach a
draft only through functions, and every function refuses from the draft's expiry time.

## Background

DEC-18 in `docs/decisions.md`: drafts are AES-GCM ciphertext; a per-draft key lives in
a separate table; server functions deny every read, write and key release from
`expires_at` (created_at + 30 days); a pg_cron job every 5 minutes hard-deletes expired
keys and ciphertext. DEC-27: tables are select-only or closed; writes go through
`security definer` functions with `set search_path = public, pg_temp`. DEC-26: SQL is
tested in PGlite through `src/db/testing/harness.ts` (`createTestDb`, `asUser`,
`asAnon`, superuser queries); see `src/db/attempts.test.ts` for the pattern, including
its 6-second start delay. `npm run check:migrations` checks RLS and `search_path`.
Spec §10: draft identity is fixed per assignment and attempt, and TTL is never extended
by edit, retry or restore.

## Decisions (do not reopen)

0. New files: `supabase/migrations/20261213000100_drafts.sql` and
   `src/db/drafts.test.ts`.
1. Tables:
   - `drafts (id uuid pk default gen_random_uuid(), user_id uuid not null references
     auth.users on delete cascade, task_slot_id text not null, created_at timestamptz
     not null, expires_at timestamptz not null, unique (user_id, task_slot_id))`;
   - `draft_keys (draft_id uuid pk references drafts on delete cascade, key bytea not
     null check (length(key) = 32))`;
   - `draft_versions (draft_id uuid references drafts on delete cascade, version int
     check (version >= 1), iv bytea check (length(iv) = 12), ciphertext bytea check
     (length(ciphertext) <= 65536), saved_at timestamptz not null, primary key
     (draft_id, version))`.

   All three enable RLS and revoke everything from `public`, `anon`, `authenticated`
   and `service_role`. No grants: the only access is through the functions.
2. `public.draft_now()` (`stable`, returns `now()`) is the only clock the draft
   functions use, so tests can replace it as superuser to move time.
3. Functions are `security definer` with `set search_path = public, pg_temp`. Execute
   rights go to `authenticated` only, except purge. Each raises `not_authenticated`
   (28000) without `auth.uid()`, `not_found` (P0002) for a draft that is missing or
   owned by someone else, and `expired` (errcode P0001, message `expired`) when
   `draft_now() >= expires_at`. Bytes travel as base64 text.
   - `start_draft(p_task_slot_id text)` returns `(draft_id, created_at, expires_at,
     key_b64)`. It reuses the caller's draft for that slot with its original times, and
     raises `expired` if that draft has expired. Otherwise it creates one with
     `created_at = draft_now()` and `expires_at = created_at + interval '30 days'`.
     The key is 32 bytes from two `gen_random_uuid()` values (hex without dashes,
     decoded; 244 random bits from the server CSPRNG, with no pgcrypto dependency).
   - `get_draft_key(p_draft_id uuid)` returns `key_b64 text`.
   - `save_draft_version(p_draft_id uuid, p_version int, p_iv_b64 text,
     p_ciphertext_b64 text)` returns `saved_at`. `p_version` must be the latest
     version + 1 (1 for the first); otherwise it raises `version_conflict` (40001).
   - `get_draft(p_draft_id uuid)` returns the latest `(version, iv_b64,
     ciphertext_b64, saved_at, expires_at)`, or no row when there is no version yet.
   - `list_drafts()` returns `(draft_id, task_slot_id, created_at, expires_at,
     latest_version)` for the caller's drafts that have not expired.
   - `purge_expired_drafts()` deletes drafts with `expires_at <= draft_now()`
     (cascade) and returns the count. Execute is revoked from everyone but the owner,
     so pg_cron (as `postgres`) can run it.
4. `docs/GO-LIVE.md`: in the Database section, after `db push`, add a step marked
   **Operator OK required**: enable `pg_cron` (Dashboard → Database → Extensions), then
   run `select cron.schedule('purge-expired-drafts', '*/5 * * * *', 'select
   public.purge_expired_drafts()');` and check it in `cron.job`.
5. Brief-check answers:
   - Backups are moot: DEC-21 has none, so nothing needs excluding.
   - `draft_now()`: revoke execute from `public` and `anon`; grant to `authenticated`.
   - Bad input raises `invalid_input` (errcode 22023) from the function, before any
     insert. That covers malformed base64, an IV that is not 12 bytes, and ciphertext
     shorter than 16 bytes (the GCM tag) or longer than 65,536 bytes.
   - Check order: `not_authenticated` → `not_found` → `expired` → `invalid_input` →
     `version_conflict`.

6. `src/db/security.test.ts` (existing): its isolation test selects every public
   table as a learner, so it fails with `permission denied` on the closed draft
   tables. Change it this way and no other: compute `closedTables` = the public tables
   where `has_table_privilege('authenticated', table, 'select')` is false; the
   isolation loop skips `closedTables`; add one test asserting `closedTables` equals
   exactly `["draft_keys", "draft_versions", "drafts"]` (sorted), so a new table that
   loses its grant by mistake fails instead of being skipped. Every other test in that
   file still runs over all tables, views and functions.

## Acceptance criteria

1. `src/db/drafts.test.ts`: user A's draft cannot be keyed, read, saved or listed by
   user B (`not_found`) or by anon. `authenticated` cannot `select` from any of the
   three tables.
2. `start_draft` twice for one slot returns the same id, times and key. Two different
   drafts get different 32-byte keys.
3. With `draft_now()` replaced to return `expires_at` exactly, `get_draft_key`,
   `save_draft_version`, `get_draft` and `start_draft` for that slot raise
   `expired`, and `list_drafts` omits the draft. One second earlier, they work.
4. Saving version 1 then 2 works; saving 2 again or 4 raises `version_conflict`; a
   13-byte IV or 65,537-byte ciphertext is rejected.
5. `purge_expired_drafts` deletes only expired drafts with their keys and versions;
   `authenticated` cannot execute it.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:migrations` and
   `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
