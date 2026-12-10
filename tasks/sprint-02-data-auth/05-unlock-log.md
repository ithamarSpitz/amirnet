---
id: S02-T5
stage: 2
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S02-T1
allowed_paths:
  - supabase/migrations/20261211000400_country_unlocks.sql
  - src/db/countryUnlocks.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Country unlocks are an append-only Postgres log: an unlock is recorded once, keeps its
first time, and can never be changed or removed by any app role.

## Background

`docs/spec/05-algorithms.md` §5.2 (Q03): an opened country is never closed again,
even after a later correction or forgetting. DEC-07 in `docs/decisions.md`: the route is
Switzerland, England, Italy, Japan. The sprint 1 gate (`src/core/gate.ts`, read only)
decides eligibility and appends `{ countryId, unlockedAt }` entries idempotently; this
table is its server copy. DEC-27: tables are select-only for the learner; writes go
through `security definer` functions using `auth.uid()` and the server's `now()`. Tests
use the PGlite harness of S02-T1 (`createTestDb`, `createUser`, `asUser`, `asAnon`,
`asAdmin`).

## Decisions (do not reopen)

0. All SQL goes in one new migration, `supabase/migrations/20261211000400_country_unlocks.sql`.
1. `public.country_unlocks`: `user_id uuid not null references auth.users(id) on delete
   cascade`, `country_id text not null check (country_id in ('switzerland', 'england',
   'italy', 'japan'))`, `unlocked_at timestamptz not null default now()`, primary key
   `(user_id, country_id)`.
2. RLS on; `revoke all` from `public`, `anon`, `authenticated` and `service_role`;
   `grant select` to `authenticated`; policy `user_id = auth.uid()`.
3. A `before update` trigger raises `'unlock_log_append_only'` (errcode `'P0001'`) for
   every role, superuser included. Deletes are blocked by grants only, so deleting the
   auth user still cascades.
4. `record_unlock(p_country_id text) returns public.country_unlocks`: `security
   definer`, `set search_path = public, pg_temp`; no user → `'not_authenticated'` errcode
   `'28000'`; insert with `unlocked_at = now()`, and on conflict return the existing row
   unchanged. Execute revoked from `public`/`anon`, granted to `authenticated`.
5. S02-T1 is merged before this task starts (`depends_on`); use its harness and do not
   recreate it.

## Acceptance criteria

1. `src/db/countryUnlocks.test.ts`: recording `switzerland` twice returns the same
   `unlocked_at` both times and leaves one row.
2. An unknown country id (`france`) is rejected and writes nothing.
3. A second learner sees none of the first learner's unlocks.
4. `update` on the table fails as a learner (permission) and as the admin
   (`unlock_log_append_only`); `delete` fails as a learner.
5. As `anon`, select and `record_unlock` fail with permission errors; deleting the auth
   user as admin removes that user's unlocks.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit the PGlite harness, `src/core` or other migrations. No Hebrew characters.
- Do not commit; the harness owns commits.
