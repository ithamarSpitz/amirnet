---
id: S10-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261218000100_learning_days.sql
  - src/db/learningDays.test.ts
  - src/db/dailyPlans.test.ts
  - src/db/readFunctions.test.ts
  - src/db/security.test.ts
  - src/data/learningStore.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
  - src/data/supabaseStore.ts
  - src/data/supabaseStore.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/learning/attempt.ts
  - src/learning/taskExercises.ts
  - src/learning/taskExercises.test.ts
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/today.json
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

Daily plans become numbered learning days, separate from calendar dates: the learner can
finish a learning day and start the next one at once, several in one calendar day,
without shortening any real-time memory interval or bypassing a country gate
(DEC-35 item 09, data model). Later S10 tasks build the same-day recall, the end-of-day
assessment, the report and the Progress page on top of this.

## Background

DEC-35 items 06, 08, 09, 10 (`docs/decisions.md`). Today one immutable plan exists per
learner and Israel study day: `daily_plans` is `unique (user_id, local_day)`
(`supabase/migrations/20261211000300_daily_plans.sql`), `save_daily_plan(p_tasks)`
returns the day's existing plan, `get_plan(p_local_day)` reads it
(`20261212000100_read_functions.sql`). `src/learning/planToday.ts` builds and saves the
plan, carrying yesterday's pending tasks forward; `src/screens/Today.tsx` shows it.
Opportunities are `unique (user_id, local_day, task_slot_id, attempt_ordinal)`
(`20261211000200_attempts.sql`) and Play uses slot `<taskId>|<exerciseId>`, so the same
task in two learning days of one calendar day would collide. Migrations are tested
in-process in `src/db/*.test.ts` (`src/db/testing/harness.ts`).

## Decisions (do not reopen)

1. One new migration, `supabase/migrations/20261218000100_learning_days.sql`. Existing
   migrations are never edited. It:
   - adds `daily_plans.seq int` (learning-day number per learner, 1, 2, 3...),
     backfilled in `local_day` order, then `not null` and `unique (user_id, seq)`; drops
     `unique (user_id, local_day)`; adds `assessed_at timestamptz null` (set by the
     end-of-day assessment in S10-T3);
   - extends the `plan_tasks.kind` check with `same_day_recall` and `day_assessment`;
   - adds `start_learning_day(p_after_seq int, p_tasks jsonb) returns uuid`: creates
     learning day `p_after_seq + 1` with the tasks (same validation as
     `save_daily_plan`) only when the learner's latest `seq` equals `p_after_seq`
     (`p_after_seq` 0 for the first); when day `p_after_seq + 1` already exists it
     returns that plan (idempotent, safe under concurrent calls); otherwise raises
     `out_of_order`. `local_day` is the Israel date of creation;
   - adds `get_current_plan() returns jsonb` (the plan with the highest `seq`, same shape
     as `get_plan` plus `seq` and `assessed_at`, or null), `get_plan_by_seq(p_seq int)`
     and `list_learning_days() returns jsonb` (seq, id, local_day, created_at,
     assessed_at, task counts by status) for the report history;
   - adds `mark_day_assessed(p_plan_id uuid) returns void` (owner only, sets
     `assessed_at` once; idempotent);
   - adds `list_plan_attempts(p_plan_id uuid) returns jsonb`: for that plan's task slots
     (slot prefix, Decision 3) every attempt with task_slot_id, item_id, family_id,
     sense_ids, evidence_type, phase, outcome, confidence, aided, submitted_at;
   - redefines (`create or replace`) `save_daily_plan(jsonb)` and `get_plan(date)` so an
     older client keeps working: the old body uses `on conflict (user_id, local_day)`,
     which errors once that constraint is dropped, and never sets `seq`. New behaviour:
     `get_plan(d)` returns the plan of `local_day = d` with the highest `seq`;
     `save_daily_plan(t)` returns that plan if one exists for today, else creates the
     next `seq` with today's `local_day`;
   - adds `list_seen_families() returns jsonb`: every `(sense_id, family_id)` the learner
     has an attempt for, in ANY phase (initial, delayed or practice). The delayed-check
     rule must use it, because `listEvidenceEvents` drops practice answers and later
     tasks record practice answers on batch exercises;
   - follows DEC-27: writes only through security definer functions, RLS on, grants
     only to `authenticated`, `revoke all ... from public, anon`.
2. `LearningStore` gains `getCurrentPlan()`, `startLearningDay(afterSeq, tasks)`,
   `getPlanBySeq(seq)`, `listLearningDays()`, `markDayAssessed(planId)`,
   `listPlanAttempts(planId)` and `listSeenFamilies()`; `StoredPlan` gains `seq` and `assessedAt`. Both the memory
   store and the Supabase store implement them with the same semantics (StoreError
   codes as today, `out_of_order` for a wrong `afterSeq`).
3. Task slots include the plan: Play passes `taskId` `<planId>:<taskId>` to
   `recordAnswer` (which builds the slot `<taskId>|<exerciseId>` in
   `src/learning/attempt.ts`) and to `attemptSeed`, so slots become
   `<planId>:<taskId>|<exerciseId>`, so the same task in two
   learning days never collides and `list_plan_attempts` finds a plan's attempts by the
   `<planId>:` prefix. The diagnostic keeps its own slots.
4. Planning (`planToday` becomes `planCurrent`, keep a thin `planToday` alias if tests
   need it): the current learning day is the plan with the highest `seq`. If there is
   none, create day 1. A new calendar day whose current plan is unfinished keeps the
   existing rule: the next learning day starts with the unfinished tasks first
   (`prior_learner_action`), then due reviews, then new material. `startNextLearningDay`
   (exported) builds the next plan the same way on request, even on the same calendar
   date; it refuses (StoreError `out_of_order` or a typed error) unless every task of the
   current day is done (S10-T3 adds: and the day is assessed). On a new calendar day whose
   current day is finished, the next learning day starts automatically. Carried tasks
   never include `same_day_recall` or `day_assessment` tasks (those belong to their own
   day). `exercisesForTask`'s delayed-check branch uses `listSeenFamilies()` (any phase)
   instead of evidence events to decide which families are seen; App's `playable` passes
   it through.
4a. After a reload, Play skips every exercise that already has an attempt in this plan
   (from `listPlanAttempts(planId)`, any phase), not only `initial` evidence, so a
   practice answer is never offered again (which would fail with `already_answered` and
   reload in a loop). Due reviews and matured checks use real time (`evaluateSense(..., now)`) and
   come before new material in every plan; country gates are unchanged. Nothing
   shortens an interval.
5. Today shows the current learning day ("learning day N") instead of the date. A
   finished learning day (all tasks done) keeps today's completion message in this task;
   S10-T3/T4 replace it with the assessment and report. Add a temporary "start the next
   learning day" button there so the flow is testable; T4 moves it to the report.

## Acceptance criteria

1. SQL tests (`src/db/learningDays.test.ts`; `createTestDb` applies every migration up
   front, so for the backfill build a test DB from a temporary migrations directory
   without the new file, insert plans with the admin helper, then apply the new file):
   backfill gives existing plans seq 1..n in
   date order; two learning days on one calendar date; `start_learning_day` is
   idempotent and rejects a stale `p_after_seq`; owner-only reads and writes; anon
   denied; `list_plan_attempts` returns only that plan's attempts; the old functions
   still work.
2. Memory-store and planner tests: finishing day 1 and starting day 2 the same calendar
   day gives a plan whose due checks are only those due by real time; a sense learned in
   day 1 is not checked in day 2 before its interval; day 2's new material respects the
   country gate.
3. Play test: the same task id in two learning days records two separate opportunities;
   a reload after a practice answer does not offer that exercise again.
3a. `startNextLearningDay` refuses while a task of the current day is pending.
3b. A delayed check never picks a family that has only a practice answer.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- The operator runs `supabase db push`; never run it or touch remote services.
- Never weaken a test to hide a regression. No new runtime dependencies.
- Do not commit; the harness owns commits.
