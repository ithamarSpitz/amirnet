---
id: S12-T2
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261220000100_game_tasks.sql
  - src/db/gameTasks.test.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/screens/today.test.tsx
  - src/locales/he/today.json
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

Plans accept a new task kind `game` (DEC-35 item 01).

## Background

Plan task kinds are checked in SQL (`plan_tasks_kind_check`, last set in
`supabase/migrations/20261219000100_spelling_errors.sql`, which also shows any kind
validation inside `start_learning_day` / `save_daily_plan`), listed in `TaskKind`
(`src/core/planner.ts`) and in the memory store's kind list, and every kind has a
`today.kind.<kind>` label checked by `src/screens/today.test.tsx`.

## Decisions (do not reopen)

1. One migration, `supabase/migrations/20261220000100_game_tasks.sql`: re-create
   `plan_tasks_kind_check` with every existing kind plus `game`, and extend any kind
   validation in the plan functions the same way (re-create those functions only if they
   list kinds). Nothing else changes.
2. Add `game` to `TaskKind` and to the memory store's kind list; the planner does not
   create it yet (S12-T4). Add `today.kind.game` to `today.json` and to the label test.

## Acceptance criteria

1. SQL test (`src/db/gameTasks.test.ts`): a plan with a `game` task is accepted by
   `start_learning_day` and read back; an unknown kind is still refused.
2. Memory store test for the same.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Do not edit earlier migrations. Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits. The operator applies the migration.
