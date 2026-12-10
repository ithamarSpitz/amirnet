---
id: S02-T4
stage: 2
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on:
  - S02-T1
allowed_paths:
  - supabase/migrations/20261211000300_daily_plans.sql
  - src/db/dailyPlans.test.ts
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

A day's plan is saved once per learner and Israel study day with immutable task ids and
order, and tasks are marked done idempotently, only through SQL functions.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.2–§3.3: the plan keeps immutable task
ids and order; yesterday's plan is never silently shortened or rewritten. The sprint 1
planner (`src/core/planner.ts`, read only) produces tasks of kinds
`prior_learner_action`, `due_review`, `matured_assigned_check`,
`assigned_replacement`, `unassigned_new_skill`, `unassigned_new_sense`,
`simulation_obligation`; `server_only_pending` goes to a waiting list and
`optional_existing_practice` is never planned, so neither is stored as a plan task.
DEC-23: the study day is Asia/Jerusalem, from the server clock. DEC-27: tables are
select-only for the learner; writes go through `security definer` functions. Tests use
the PGlite harness of S02-T1 (`createTestDb`, `createUser`, `asUser`, `asAnon`,
`asAdmin`).

## Decisions (do not reopen)

0. All SQL goes in one new migration, `supabase/migrations/20261211000300_daily_plans.sql`.
1. `public.daily_plans`: `id uuid primary key default gen_random_uuid()`, `user_id uuid
   not null references auth.users(id) on delete cascade`, `local_day date not null`,
   `created_at timestamptz not null default now()`, unique `(user_id, local_day)`.
2. `public.plan_tasks`: `plan_id uuid not null references public.daily_plans(id) on
   delete cascade`, `user_id uuid not null references auth.users(id) on delete
   cascade`, `task_id text not null`, `position int not null check (position >= 1)`,
   `kind text not null check` (the seven stored kinds above), `minutes int not null
   check (minutes >= 0)`, `status text not null default 'pending' check (in pending,
   done)`, `completed_at timestamptz null`, primary key `(plan_id, task_id)`, unique
   `(plan_id, position)`.
3. `save_daily_plan(p_tasks jsonb) returns uuid`: `p_tasks` is a JSON array of `{ "id":
   text, "kind": text, "minutes": int }`; the day is `(now() at time zone
   'Asia/Jerusalem')::date`. If the learner already has a plan for that day, return its
   id and change nothing. Otherwise insert the plan and its tasks with `position` 1..n
   in array order, all in one statement block so a bad task (unknown kind, duplicate
   id, negative minutes) saves nothing. An empty array saves an empty plan. Input is
   built by the app's planner: a null or non-array `p_tasks`, a blank id, non-integer
   minutes or a missing field raises `'invalid_tasks'` errcode `'22023'`; extra fields
   are ignored.
4. `complete_plan_task(p_plan_id uuid, p_task_id text) returns void`: a task that is
   missing or not the caller's → `raise 'not_found' using errcode = 'P0002'`; a
   `pending` task becomes `done` with `completed_at = now()`; a `done` task is left
   unchanged.
5. Both functions: `security definer`, `set search_path = public, pg_temp`, no user →
   `'not_authenticated'` errcode `'28000'`; execute revoked from `public`/`anon`, granted
   to `authenticated`. Both tables: RLS on, `revoke all` from `public`, `anon`,
   `authenticated`, `service_role`, `grant select` to `authenticated`, policy `user_id =
   auth.uid()`.
6. S02-T1 is merged before this task starts (`depends_on`); use its harness and do not
   recreate it.

## Acceptance criteria

1. `src/db/dailyPlans.test.ts`: saving three tasks stores them with positions 1, 2, 3
   in the given order, `status` `pending`, on the server's Asia/Jerusalem day.
2. Saving again the same day with different tasks returns the same plan id and leaves
   the original three tasks unchanged.
3. Completing a task twice leaves it `done` with the first `completed_at`; a second
   learner gets `not_found` for it and sees none of the first learner's rows.
4. A task list containing `server_only_pending`, a duplicate id or negative minutes
   raises an error and saves no plan.
5. As `anon`, selects and function calls fail with permission errors; as a learner,
   direct `insert`, `update` and `delete` on both tables fail.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not edit the PGlite harness, `src/core` or other migrations. No Hebrew characters.
- Do not commit; the harness owns commits.
