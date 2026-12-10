---
id: S01-T8
stage: 4
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S01-T4
allowed_paths:
  - src/core/planner.ts
  - src/core/planner.test.ts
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

`buildDailyPlan(input)` in `src/core/planner.ts` returns the same ordered task list,
remaining minutes and reason for identical inputs, following the spec's priority order.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.2–§3.3 and
`docs/spec/05-algorithms.md` §5.3 define the plan: yesterday's unfinished learner work
first, in its exact order, even if the simulation is postponed (Q01); no new allocation
while prior work remains; then due obligations (reviews, matured checks, replacements)
by due time; new units only in the current country and only when no backlog remains.
During the service period (until 2027-01-31) a regular day is about one hour; exceeding it
is allowed only on a simulation day for the simulation (Q02); afterwards up to six hours.
A server-only pending job is not unfinished learner work (B11 lists the task kinds).
Yesterday's plan is never silently shortened to fit the budget. `isServicePeriod` comes
from `src/core/time.ts` (S01-T4).

## Decisions (do not reopen)

1. Export `type TaskKind = "prior_learner_action" | "due_review" |
   "matured_assigned_check" | "assigned_replacement" | "unassigned_new_skill" |
   "unassigned_new_sense" | "server_only_pending" | "simulation_obligation" |
   "optional_existing_practice"` and `type PlanTask = { id: string; kind: TaskKind;
   minutes: number; dueAt: Date | null; order: number }`.
2. Export `buildDailyPlan(input: { localDay: string; isSimulationDay: boolean;
   requestedMinutes: number; tasks: PlanTask[] }): { tasks: PlanTask[]; deferred: { id:
   string; reason: "prior_work_first" | "not_simulation_day" | "backlog" |
   "over_budget" }[]; waiting: PlanTask[]; budgetMinutes: number; remainingMinutes:
   number; reason: "prior_work" | "obligations" | "new_material" | "empty" }`.
3. Budget: cap = 60 in the service period, 360 after; `budgetMinutes =
   min(requestedMinutes, cap)`.
4. Order: (a) all `prior_learner_action` by `order` then `id`, always kept even over
   budget; (b) `simulation_obligation` only if `isSimulationDay` and no prior task, and
   its minutes do not count against the service-period cap, otherwise deferred with
   `prior_work_first` or `not_simulation_day`; (c) `due_review`,
   `matured_assigned_check`, `assigned_replacement` by `dueAt` (null last), then `id`,
   added while they fit the remaining budget; (d) only if no prior task and every task in
   (c) fitted: `unassigned_new_skill` then `unassigned_new_sense`, each by `order` then
   `id`, while they fit; otherwise deferred with `backlog`; (e)
   `server_only_pending` go to `waiting`, never to `tasks`; (f)
   `optional_existing_practice` is never planned (offered after the plan ends).
   Obligations that do not fit are deferred with `over_budget`.
5. `reason` is `prior_work` when any prior task exists, else `obligations` when (c) is
   non-empty, else `new_material` when (d) added tasks, else `empty`.
6. Pure and deterministic: no ambient clock, no randomness, input arrays not mutated.
7. Details: `remainingMinutes = max(0, budgetMinutes - minutes of planned tasks that
   count against the budget)`. After the service period a simulation obligation is
   treated as an obligation in step (c) order (before reviews) and counts against the
   budget, deferred with `over_budget` if it does not fit. Steps (c) and (d) scan in
   canonical order and keep scanning past a task that does not fit (a later smaller one
   may be planned); any unit in (d) that does not fit is deferred with `over_budget`.
   Canonical order for simulations, `waiting` and every other list is `order`, then
   `id`; `deferred` is in the order tasks were considered. The S01-T4 time module is
   merged before this task starts (`depends_on`); S01-T1 tooling is merged earlier still.
8. A simulation deferral with prior work present uses `prior_work_first` (checked
   first), else `not_simulation_day`. `reason` is `obligations` when a simulation is
   planned or step (c) is non-empty.
9. Inputs are trusted (built by the app, not the learner): minutes are finite and
   non-negative, `localDay` is `YYYY-MM-DD`, dates are valid. No validation or
   normalisation is needed and tests need not cover malformed input.

## Acceptance criteria

1. `src/core/planner.test.ts`: two prior tasks plus three due reviews and new senses →
   prior tasks first in their order, then reviews, no new sense, `reason: "prior_work"`.
2. Simulation day 2027-01-15 with no prior work: the 120-minute simulation is planned
   although the cap is 60; on the same day with a prior task it is deferred with
   `prior_work_first`; on a non-simulation day with `not_simulation_day`.
3. No backlog and spare budget on 2027-02-10 with `requestedMinutes` 400: budget is 360
   and new skills come before new senses; when one obligation does not fit, every new
   unit is deferred with `backlog`.
4. `server_only_pending` tasks appear only in `waiting` and do not change `reason`.
5. Calling `buildDailyPlan` twice with the same input (tasks given in shuffled order)
   returns deep-equal results, and the input array is unchanged.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No new dependencies; no Hebrew characters. Do not record or infer any health or
  fatigue diagnosis.
- Do not commit; the harness owns commits.
