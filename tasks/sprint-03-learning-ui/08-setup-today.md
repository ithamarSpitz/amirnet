---
id: S03-T8
stage: 3
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T2
  - S03-T4
  - S03-T6
allowed_paths:
  - src/screens/Setup.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/locales/he/today.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The learner completes setup with no silent defaults, and the Today screen asks how they
feel, then shows today's plan in order with the remaining minutes and a way to start
the next task.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.1: setup asks the exam date if known,
the reminder time and the simulation day, with no silent default. §3.2: a returning
learner gets a short fatigue question (alert / normal / a bit tired / very tired), a
short explanation of the plan, then the next task; a regular clock shows remaining plan
time only; finishing shows a short completion message, not a report. Fatigue never
changes mastery thresholds; for now it is only asked and shown. Read-only modules:
`LearningStore`, `StoredPlan`, `StoreError` (`src/data/learningStore.ts`),
`createMemoryStore` (`src/data/memoryStore.ts`), `planToday`
(`src/learning/planToday.ts`), `routeToHash` (`src/app/router.ts`), `t`
(`src/i18n/index.ts`, loads every `src/locales/he/*.json`).

## Decisions (do not reopen)

0. New files: `src/screens/Setup.tsx`, `src/screens/Today.tsx`.
1. `Setup({ store, onDone })`: exam date (optional `type="date"`), simulation weekday
   (a select with an empty first option and Sunday..Saturday), reminder time
   (`type="time"`, empty). Save stays disabled until weekday and time are chosen; it
   calls `store.saveSettings` and then `onDone()`. A `StoreError` shows a generic error
   message.
2. `Today({ store, senseIds })`: first the fatigue question (four buttons). Then it calls
   `planToday(store, senseIds)` and shows a loading state, then the tasks in position
   order with a label per kind, `done` tasks marked in words, and the remaining minutes
   (sum of pending task minutes). The first pending task has a start link to
   `routeToHash({ name: "play", taskId })`. When no task is pending, show the completion
   message. An empty plan shows a "nothing planned today" message. A `StoreError` with
   code `offline` shows an offline message with a retry button.
3. All strings come from `t()` with keys in `src/locales/he/today.json` (`today.*` and
   `setup.*`), including a Hebrew label for each task kind.
4. `Setup` also accepts an optional `initial?: Settings` and prefills the fields from it (editing). On Today, any `StoreError` other than `offline` shows a generic error message with the same retry button.

## Acceptance criteria

1. `src/screens/today.test.tsx` (jsdom, memory store): Setup's save button is disabled
   until weekday and time are chosen; saving stores exactly the chosen values and calls
   `onDone`.
2. Today shows the fatigue question first; after an answer it lists the planned tasks in
   order with the remaining minutes.
3. With one task completed in the store, it is marked done, the minutes drop, and the
   start link points to the next pending task's `#play/` hash.
4. A store whose `serverNow` rejects with `StoreError("offline")` shows the offline
   message; retry after the store recovers shows the plan.
5. With every task done, the completion message is shown and no start link.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No device clock for plan decisions. Do not record or infer a health diagnosis from
  fatigue. No new dependencies; Hebrew only in `src/locales/he/today.json`.
- Do not commit; the harness owns commits.
