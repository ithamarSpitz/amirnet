---
id: S03-T2
stage: 1
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/data/learningStore.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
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

Screens and learning services talk to one `LearningStore` interface, and an in-memory
implementation with the same rules as the SQL functions lets the app and its tests run
with no Supabase project.

## Background

Sprint 2 added migrations in `supabase/migrations/` (read only here) with these
functions: `save_settings`, `allocate_opportunity`, `submit_attempt`,
`save_daily_plan`, `complete_plan_task`, `record_unlock`, the `evidence_events` view,
and tables `learner_settings`, `daily_plans`, `plan_tasks`, `country_unlocks`. Their
rules: settings need weekday and reminder time; the opportunity slot `(day, task slot,
ordinal)` is unique and re-allocation returns the same id; one attempt per opportunity;
a repeated `operation_id` returns the same attempt; a day's plan is saved once and never
changed; completing a task is idempotent; unlocks are append-only and keep the first
time; the study day is the Asia/Jerusalem date of the server clock. DEC-24 and DEC-27
in `docs/decisions.md`. Sprint 1 types (read only): `EvidenceEvent` in
`src/core/mastery.ts`, `UnlockEntry` in `src/core/gate.ts`, `TaskKind` in
`src/core/planner.ts`, `AttemptOutcome` and `Confidence` in `src/core/fsrs.ts`,
`localDay` in `src/core/time.ts`. A Supabase implementation follows in S03-T3.

## Decisions (do not reopen)

1. `src/data/learningStore.ts` exports `Settings = { examDate: string | null;
   simulationWeekday: number; reminderTime: string; setupCompletedAt: Date }`,
   `StoredTask = { taskId: string; position: number; kind: TaskKind; minutes: number;
   status: "pending" | "done"; completedAt: Date | null }`, `StoredPlan = { id: string;
   localDay: string; tasks: StoredTask[] }` (tasks by position), `OpportunityInput = {
   taskSlotId: string; attemptOrdinal: number; itemId: string; itemVersion: number;
   evidenceType: "recall" | "comprehension"; phase: "initial" | "delayed" | "practice";
   familyId: string; senseIds: string[] }`, `AttemptInput = { opportunityId: string;
   operationId: string; outcome: AttemptOutcome; confidence: Confidence | null; aided:
   boolean }`.
2. `interface LearningStore { serverNow(): Promise<Date>; getSettings():
   Promise<Settings | null>; saveSettings(s: { examDate: string | null;
   simulationWeekday: number; reminderTime: string }): Promise<Settings>;
   getPlan(localDay: string): Promise<StoredPlan | null>; savePlan(tasks: { id: string;
   kind: TaskKind; minutes: number }[]): Promise<string>; completeTask(planId: string,
   taskId: string): Promise<void>; allocateOpportunity(o: OpportunityInput):
   Promise<string>; submitAttempt(a: AttemptInput): Promise<{ id: string; submittedAt:
   Date }>; listEvidenceEvents(): Promise<EvidenceEvent[]>; listUnlocks():
   Promise<UnlockEntry[]>; recordUnlock(countryId: string): Promise<UnlockEntry> }`.
3. `class StoreError extends Error` with `code: "not_authenticated" | "not_found" |
   "already_answered" | "operation_conflict" | "missing_setting" | "invalid_tasks" |
   "invalid_input" | "offline" | "unknown"`, constructed as `new StoreError(code, message?)`. Store
   methods reject only with `StoreError`.
4. `src/data/memoryStore.ts` exports `createMemoryStore(options: { now: () => Date }):
   LearningStore`. It applies every rule listed in Background, takes all times and the
   study day from `options.now()`, returns copies (callers cannot mutate its state), and
   builds `listEvidenceEvents` like the SQL view: one event per sense of each attempted
   `initial` or `delayed` opportunity, `itemValid: true`. `recordUnlock` accepts only
   `switzerland`, `england`, `italy`, `japan` (else `not_found`). Ids come from
   `crypto.randomUUID()`.
5. `invalid_input` covers every other rejected value the SQL constraints would refuse (weekday outside 0..6, ordinal or version below 1, unknown evidence type, phase or outcome, empty `senseIds`); the memory store checks these and writes nothing.

## Acceptance criteria

1. `src/data/memoryStore.test.ts` (clock controlled by the test): saving settings
   without a weekday rejects with `missing_setting`; valid settings read back.
2. A plan saved twice on one study day returns the same id with the first tasks; a
   clock moved past Israel midnight starts a new day; completing a task twice keeps the
   first `completedAt`.
3. Re-allocating the same slot returns the same id; resubmitting the same
   `operationId` returns the same attempt; a new operation on an answered opportunity
   rejects with `already_answered`.
4. `listEvidenceEvents` returns one event per sense for an `initial` opportunity with
   two senses and none for `practice`; `submittedAt` comes from the store clock.
5. `recordUnlock` twice keeps the first time; `france` rejects with `not_found`;
   mutating a returned object does not change later reads.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network, no `localStorage`, no new dependencies, no Hebrew characters.
- Do not commit; the harness owns commits.
