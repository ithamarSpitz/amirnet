---
id: S02-T8
stage: 3
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S02-T2
  - S02-T3
  - S02-T4
  - S02-T5
allowed_paths:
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
  - npm run check:hebrew
---

# Goal

One test proves, for every table, view and function in `public` (found from the
catalog, so future migrations are covered automatically), that learners cannot see each
other's data, `anon` reaches nothing and nobody writes to a table directly.

## Background

`docs/spec/10-privacy-storage-recovery.md` B07/B14: do not assume RLS protects; prove
separation with two synthetic identities and negative tests. DEC-26 and DEC-27 in
`docs/decisions.md`: migrations in `supabase/migrations/` are tested in PGlite; tables
are select-only for `authenticated` under RLS, all writes go through `security definer`
functions with a fixed `search_path`, and Supabase grants new objects to `anon`,
`authenticated` and `service_role` by default, so each migration must revoke. Stage 2
added four migrations with these functions: `save_settings(date, smallint, time)`,
`allocate_opportunity(text, int, text, int, text, text, text, text[])`,
`submit_attempt(uuid, uuid, text, text, boolean)`, `save_daily_plan(jsonb)`,
`complete_plan_task(uuid, text)`, `record_unlock(text)`, and the view
`evidence_events`. Tests use the PGlite harness of S02-T1 (`createTestDb`,
`createUser`, `asUser`, `asAnon`, `asAdmin`).

## Decisions (do not reopen)

1. Relations and functions are listed from `pg_class`/`pg_proc` for schema `public`
   (tables `relkind 'r'`, views `'v'`, functions `prokind 'f'` excluding trigger
   functions, whose return type is `trigger`); none is hard-coded except in the
   seeding step. The test fails with the object's name when a check
   fails.
2. Privilege checks use `has_table_privilege` and `has_function_privilege` as the admin.
3. Seeding: two learners each call `save_settings`, `allocate_opportunity` then
   `submit_attempt` for an `initial` opportunity, `save_daily_plan` with two tasks then
   `complete_plan_task` for one, and `record_unlock('switzerland')`.
4. Isolation rule for every table and view: rows visible to learner A plus rows visible
   to learner B equals the admin's total, and each learner sees at least one row.
5. If a check fails because a migration is wrong, do not change the migration: stop and
   report the object and the failed rule.
6. S02-T1 is merged before this task starts (`depends_on`); use its harness and do not
   recreate it.

## Acceptance criteria

1. `src/db/security.test.ts`: every table in `public` has row-level security enabled,
   and every view has `security_invoker=true` in its options.
2. `anon` has no `select`, `insert`, `update` or `delete` privilege on any table or
   view, and no `execute` privilege on any function in `public`.
3. `authenticated` has no `insert`, `update` or `delete` privilege on any table in
   `public`.
4. Every function in `public` is `security definer` and its `proconfig` sets
   `search_path`.
5. After seeding, the isolation rule holds for every table and view.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit migrations or the PGlite harness. No Hebrew characters.
- Do not commit; the harness owns commits.
