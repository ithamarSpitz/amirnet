---
id: S02-T2
stage: 2
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on:
  - S02-T1
allowed_paths:
  - supabase/migrations/20261211000100_learner_settings.sql
  - src/db/learnerSettings.test.ts
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The learner's settings (exam date, simulation weekday, reminder time) are stored in
Postgres, readable only by that learner and changed only through one SQL function that
refuses to complete setup with a silent default.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.1: at start the learner sets the exam
date if known, the reminder time and the simulation day, with **no silent default**;
setup must be complete before diagnosis. FR-017 and DEC-09 in `docs/decisions.md`: the
exam date is an optional setting. DEC-23: the study day is Asia/Jerusalem. DEC-27:
tables are select-only for the learner under RLS; changes go through `security definer`
functions using `auth.uid()` and the server's `now()`. Tests use the PGlite harness of
S02-T1 (`createTestDb`, `createUser`, `asUser`, `asAnon`, `asAdmin` in the
`src/db/testing` harness module), which loads every file in `supabase/migrations/`.

## Decisions (do not reopen)

0. All SQL goes in one new migration, `supabase/migrations/20261211000100_learner_settings.sql`.
1. Table `public.learner_settings`: `user_id uuid primary key references auth.users(id)
   on delete cascade`, `exam_date date null`, `simulation_weekday smallint not null check
   (simulation_weekday between 0 and 6)` (0 = Sunday), `reminder_time time not null`,
   `time_zone text not null default 'Asia/Jerusalem' check (time_zone =
   'Asia/Jerusalem')`, `setup_completed_at timestamptz not null default now()`,
   `updated_at timestamptz not null default now()`. A row exists only once setup is
   complete.
2. RLS enabled. `revoke all` on the table from `public`, `anon`, `authenticated` and
   `service_role`; `grant select` to `authenticated`; one policy: select where
   `user_id = auth.uid()`.
3. Function `public.save_settings(p_exam_date date, p_simulation_weekday smallint,
   p_reminder_time time) returns public.learner_settings`, `language plpgsql security
   definer set search_path = public, pg_temp`. No user → `raise exception
   'not_authenticated' using errcode = '28000'`. Null weekday or reminder time → `raise
   exception 'missing_setting' using errcode = '22023'`. Upsert on `user_id`: insert
   sets both timestamps to `now()`; update keeps `setup_completed_at` and sets
   `updated_at = now()`. Returns the row.
4. `revoke execute` on the function from `public` and `anon`; `grant execute` to
   `authenticated`.
5. S02-T1 is merged before this task starts (`depends_on`); use its harness and do not
   recreate it.

## Acceptance criteria

1. `src/db/learnerSettings.test.ts`: a learner calls `save_settings('2027-03-01', 5,
   '19:30')` and reads back exactly those values with `time_zone` `Asia/Jerusalem`; a
   second learner sees no rows.
2. A later save with a null exam date updates the row, keeps `setup_completed_at`, and
   leaves `updated_at` no earlier than before.
3. A null weekday or null reminder time raises `missing_setting` and writes nothing.
4. As `anon`, selecting from the table and calling the function both fail with a
   permission error; as a learner, a direct `insert`, `update` or `delete` on the table
   fails with a permission error.
5. Weekday 7 is rejected and writes nothing.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit the PGlite harness or other migrations. No Hebrew characters.
- Do not commit; the harness owns commits.
