---
id: S03-T3
stage: 2
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T2
allowed_paths:
  - supabase/migrations/20261212000100_read_functions.sql
  - src/db/readFunctions.test.ts
  - src/data/supabaseStore.ts
  - src/data/supabaseStore.test.ts
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`createSupabaseStore(client)` implements `LearningStore` on the sprint 2 SQL functions,
with two new read functions, so the app can use the real back end once a project exists
while every test stays offline.

## Background

S03-T2 defined `LearningStore`, its types and `StoreError` in
`src/data/learningStore.ts` (read only here). Sprint 2 migrations (read only) define
`save_settings(p_exam_date, p_simulation_weekday, p_reminder_time)`,
`allocate_opportunity(p_task_slot_id, p_attempt_ordinal, p_item_id, p_item_version,
p_evidence_type, p_phase, p_family_id, p_sense_ids)`, `submit_attempt(p_opportunity_id,
p_operation_id, p_outcome, p_confidence, p_aided)`, `save_daily_plan(p_tasks)`,
`complete_plan_task(p_plan_id, p_task_id)`, `record_unlock(p_country_id)`, the
`evidence_events` view and the `learner_settings` and `country_unlocks` tables. They
raise `not_authenticated` (28000), `not_found` (P0002), `already_answered` and
`operation_conflict` (23505), `missing_setting` and `invalid_tasks` (22023). DEC-26 and
DEC-27 in `docs/decisions.md`: functions are `security definer` with a fixed
`search_path`, execute revoked from `anon`; `src/db/security.test.ts` checks every
function in `public` automatically. DB tests use the PGlite harness in
`src/db/testing/harness.ts` (`createTestDb`, `createUser`, `asUser`, `asAnon`,
`asAdmin`). No Supabase project exists; tests never use the network.

## Decisions (do not reopen)

1. Migration `supabase/migrations/20261212000100_read_functions.sql` adds
   `public.server_now() returns timestamptz` and `public.get_plan(p_local_day date)
   returns jsonb`: the caller's plan for that day as `{ "id", "local_day", "tasks": [{
   "task_id", "position", "kind", "minutes", "status", "completed_at" }] }` ordered by
   `position`, or SQL `null`. Both `security definer`, `set search_path = public,
   pg_temp`, `not_authenticated` (28000) without a user, execute revoked from `public`
   and `anon` and granted to `authenticated`.
2. `src/data/supabaseStore.ts` exports `type DbClient = { rpc(fn: string, args?:
   Record<string, unknown>): PromiseLike<{ data: unknown; error: DbError | null }>;
   from(table: string): { select(columns: string): PromiseLike<{ data: unknown; error:
   DbError | null }> } }` with `DbError = { code?: string; message: string }` (a subset
   of `SupabaseClient`), and `createSupabaseStore(client: DbClient): LearningStore`.
3. Writes and `serverNow`/`getPlan` call the RPCs with the exact `p_*` argument names.
   `getSettings` reads `learner_settings`, `listEvidenceEvents` reads `evidence_events`,
   `listUnlocks` reads `country_unlocks`, each with `select("*")` (RLS limits rows to the
   caller). Snake-case columns map to the camelCase store types; timestamps become
   `Date`.
4. Error mapping to `StoreError`: a message equal to one of the store codes → that code;
   code `28000` → `not_authenticated`; a thrown `TypeError` or a message containing
   `Failed to fetch` or `fetch failed` → `offline`; anything else → `unknown`.
5. SQL errcode `23514` (check violation) or `22P02` (invalid text) maps to `invalid_input`.

## Acceptance criteria

1. `src/db/readFunctions.test.ts`: `get_plan` returns the caller's saved plan with
   tasks in position order, SQL null for a day without a plan, and nothing of another
   learner's; `anon` cannot execute either function.
2. `npm test` passes, including the existing catalog-driven security test, which now
   covers the new functions.
3. `src/data/supabaseStore.test.ts` uses a recording fake `DbClient`: each write method
   calls the right RPC with the right `p_*` arguments.
4. Rows returned by the fake for settings, plans, evidence events and unlocks map to the
   store types, including `Date` fields.
5. The fake returning `{ message: "already_answered", code: "23505" }`, code `28000`,
   and a thrown `TypeError` produce `StoreError` codes `already_answered`,
   `not_authenticated` and `offline`.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit earlier migrations, the harness or `src/data/learningStore.ts`. No network
  in tests, no new dependencies, no Hebrew characters.
- Do not commit; the harness owns commits.
