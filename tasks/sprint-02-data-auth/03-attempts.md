---
id: S02-T3
stage: 2
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S02-T1
allowed_paths:
  - supabase/migrations/20261211000200_attempts.sql
  - src/db/attempts.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Answer opportunities and attempts are stored with server times, one result per
opportunity and idempotent retries, and the learner can read them back as the evidence
events the mastery module consumes.

## Background

`docs/spec/10-privacy-storage-recovery.md` "E/B05 opportunity identity": the slot
identity (user, plan, task slot, attempt ordinal) is unique and atomic allocation returns
the same opportunity id to competing requests; one valid result per opportunity; a
unique `operation_id` makes retries safe. `docs/spec/05-algorithms.md` time contract:
memory order follows server `submitted_at`; the device clock never decides. DEC-27 in
`docs/decisions.md`: grading happens on the device with deterministic checks; the server
records the outcome with its own `now()`; answer text is not sent; tables are
select-only and writes go through `security definer` functions. The mastery module of
sprint 1 (`src/core/mastery.ts`, read only) consumes events shaped `{ id, senseId,
phase, evidenceType, outcome, confidence, aided, itemFamilyId, itemValid, submittedAt
}`; outcomes are `correct | incorrect | uncertain | pending | invalid_item | assisted`
and confidence is `knew | hesitated | guessed`. Tests use the PGlite harness of S02-T1
(`createTestDb`, `createUser`, `asUser`, `asAnon`, `asAdmin`).

## Decisions (do not reopen)

0. All SQL goes in one new migration, `supabase/migrations/20261211000200_attempts.sql`.
1. `public.opportunities`: `id uuid primary key default gen_random_uuid()`, `user_id
   uuid not null references auth.users(id) on delete cascade`, `local_day date not
   null`, `task_slot_id text not null`, `attempt_ordinal int not null check
   (attempt_ordinal >= 1)`, `item_id text not null`, `item_version int not null check
   (item_version >= 1)`, `evidence_type text not null check (in recall, comprehension)`,
   `phase text not null check (in initial, delayed, practice)`, `family_id text not
   null`, `sense_ids text[] not null check (cardinality(sense_ids) >= 1)`,
   `presented_at timestamptz not null default now()`, unique `(user_id, local_day,
   task_slot_id, attempt_ordinal)`.
2. `public.attempts`: `id uuid primary key default gen_random_uuid()`, `opportunity_id
   uuid not null unique references public.opportunities(id) on delete cascade`,
   `user_id uuid not null references auth.users(id) on delete cascade`, `operation_id
   uuid not null unique`, `outcome text not null` (the six outcomes), `confidence text
   null` (the three values), `aided boolean not null`, `submitted_at timestamptz not
   null default now()`.
3. `allocate_opportunity(p_task_slot_id text, p_attempt_ordinal int, p_item_id text,
   p_item_version int, p_evidence_type text, p_phase text, p_family_id text, p_sense_ids
   text[]) returns uuid`: `local_day` = `(now() at time zone 'Asia/Jerusalem')::date`;
   insert, and on a slot conflict return the existing id unchanged (first call's item
   fields win).
4. `submit_attempt(p_opportunity_id uuid, p_operation_id uuid, p_outcome text,
   p_confidence text, p_aided boolean) returns public.attempts`: an opportunity that is
   missing or not the caller's → `raise 'not_found' using errcode = 'P0002'`; an
   existing attempt with this `operation_id` on this opportunity by this user is
   returned unchanged; the same `operation_id` anywhere else → `'operation_conflict'`
   errcode `'23505'`; an opportunity that already has an attempt → `'already_answered'`
   errcode `'23505'`; otherwise insert with `submitted_at = now()`.
5. View `public.evidence_events with (security_invoker = true)`: one row per sense of
   each attempted opportunity whose phase is `initial` or `delayed`; columns `id`
   (attempt id), `user_id`, `sense_id`, `phase`, `evidence_type`, `outcome`,
   `confidence`, `aided`, `item_family_id`, `item_valid` (constant `true` until item
   withdrawal exists), `submitted_at`.
6. Both functions: `security definer`, `set search_path = public, pg_temp`, no user →
   `'not_authenticated'` errcode `'28000'`; execute revoked from `public`/`anon`,
   granted to `authenticated`. Both tables: RLS on, `revoke all` from `public`, `anon`,
   `authenticated`, `service_role`, `grant select` to `authenticated`, policy `user_id =
   auth.uid()`. The view: revoke from `public`/`anon`, grant select to `authenticated`.
7. S02-T1 is merged before this task starts (`depends_on`); use its harness and do not
   recreate it.

## Acceptance criteria

1. `src/db/attempts.test.ts`: allocating the same slot twice returns the same id;
   another learner's identical slot gets a different id; `local_day` equals the
   server's Asia/Jerusalem date.
2. `submit_attempt` stores `submitted_at` from the server; repeating it with the same
   `operation_id` returns the same row and leaves one attempt; a new `operation_id` on
   an answered opportunity raises `already_answered`.
3. A second learner gets `not_found` submitting on the first learner's opportunity and
   sees no rows of the first learner in either table or the view.
4. As `anon`, selects and function calls fail with permission errors; as a learner,
   direct `insert`, `update` and `delete` on both tables fail.
5. An `initial` opportunity with two senses yields two `evidence_events` rows with the
   mapped fields; a `practice` opportunity and an unanswered one yield none.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit the PGlite harness, `src/core` or other migrations. No answer text column.
  No Hebrew characters.
- Do not commit; the harness owns commits.
