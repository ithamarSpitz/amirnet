---
id: S03-T6
stage: 2
model_class: hard_worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S03-T1
  - S03-T2
allowed_paths:
  - src/learning/planToday.ts
  - src/learning/taskExercises.ts
  - src/learning/attempt.ts
  - src/learning/learning.test.ts
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Three services connect the pure core to the store: build or reuse today's plan, choose
the exercises for a plan task, and record one answered exercise so it counts only after
the store confirms it.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.2: yesterday's unfinished tasks come
first in their order; then due checks; new units only when there is no backlog; the plan
is saved once per day. `docs/spec/05-algorithms.md` §5.1: per sense, independent initial
evidence (a recall and a comprehension in different item families), then delayed checks
in families not used in the cycle. `docs/spec/06-game-world.md`: a task is not complete
before server confirmation. Read-only modules: `buildDailyPlan` (`src/core/planner.ts`),
`evaluateSense` (`src/core/mastery.ts`), `localDay` and `isServicePeriod`
(`src/core/time.ts`), `grade` (`src/core/grading.ts`), `Exercise` and `Response`
(`src/content/exercise.ts`), `LearningStore`, `StoredPlan`, `StoredTask`, `StoreError`
(`src/data/learningStore.ts`), and `createMemoryStore` (`src/data/memoryStore.ts`) for
tests. Simulations come in a later sprint and FSRS memory state is not stored yet, so
today's plan has no simulation and no `due_review` tasks.

## Decisions (do not reopen)

0. New files: `src/learning/planToday.ts` (`planToday`), `src/learning/taskExercises.ts` (`exercisesForTask`), `src/learning/attempt.ts` (`recordAnswer`, `finishTask`).
1. `planToday(store: LearningStore, senseIds: string[]): Promise<StoredPlan>`: `now =
   await store.serverNow()`, `day = localDay(now)`. If `store.getPlan(day)` exists,
   return it. Otherwise build planner input: yesterday's pending tasks as
   `prior_learner_action` (same `id`, `order` = position, same minutes); for each sense in
   `senseIds` evaluated with `evaluateSense(events of that sense, now)`: state
   `delayed_due` with `nextCheckEarliest <= now` → `matured_assigned_check` id
   `check:<senseId>`, 3 minutes, `dueAt` = `nextCheckEarliest`; state `unseen` →
   `unassigned_new_sense` id `learn:<senseId>`, 6 minutes, `order` = index in `senseIds`.
   Call `buildDailyPlan` with `isSimulationDay: false` and `requestedMinutes` = 60 in the
   service period, else 360; save its `tasks` with `store.savePlan` and return
   `store.getPlan(day)`.
2. `exercisesForTask(taskId: string, exercises: Exercise[], events: EvidenceEvent[]): {
   exercise: Exercise; phase: "initial" | "delayed" }[]`: `learn:<s>` → the first
   comprehension exercise for sense `s`, then the first recall exercise for `s` in a
   different family, both `initial`; `check:<s>` → one exercise for `s` whose family is
   not used by any event of `s`, recall preferred, phase `delayed`; other ids or no
   suitable exercise → `[]`. "First" means input order.
3. `recordAnswer(store, input: { taskId: string; attemptOrdinal: number; exercise:
   Exercise; phase: "initial" | "delayed" | "practice"; response: Response; confidence:
   Confidence | null; aided: boolean; operationId: string }): Promise<{ outcome:
   "correct" | "incorrect"; submittedAt: Date }>` allocates the opportunity (slot =
   `taskId` + `exercise.id`), grades locally, submits, and resolves only after the store
   confirms. A `StoreError` rejects unchanged; retrying with the same `operationId`
   returns the same result.
4. `finishTask(store, planId: string, taskId: string): Promise<void>` calls
   `completeTask`; callers use it only after every `recordAnswer` for the task resolved.
5. The opportunity `taskSlotId` is `${taskId}|${exercise.id}`. A `matured_assigned_check` input uses `order` = the sense's index in `senseIds`. Tasks listed in `depends_on` are merged before this task starts; use their modules and do not recreate them.

## Acceptance criteria

1. `src/learning/learning.test.ts` (memory store, controlled clock): a first day with
   three senses plans `learn:` tasks only; calling `planToday` again returns the same plan
   id and tasks.
2. Next day, an unfinished `learn:` task comes first as `prior_learner_action` and no new
   `learn:` task is added while it is pending.
3. After initial evidence and 25 hours, `planToday` on a new day plans
   `check:<sense>`; `exercisesForTask` for it returns an exercise in an unused family
   with phase `delayed`.
4. `exercisesForTask("learn:s", ...)` returns a comprehension then a recall exercise in
   different families; an unknown id returns `[]`.
5. `recordAnswer` with a wrong typed answer resolves `incorrect` with the store's time;
   when the store rejects with `offline`, the promise rejects with that `StoreError` and
   a retry with the same `operationId` after reconnecting records exactly one attempt.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No device clock in these services (time only from `store.serverNow()` or stored
  times). No new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
