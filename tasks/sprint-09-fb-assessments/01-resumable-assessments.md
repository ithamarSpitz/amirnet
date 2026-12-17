---
id: S09-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/learning/assessmentSession.ts
  - src/learning/assessmentSession.test.ts
  - src/screens/Diagnosis.tsx
  - src/screens/Diagnosis.test.tsx
  - src/games/GameShell.tsx
  - src/games/games.test.tsx
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/diagnosis.json
  - src/locales/he/games.json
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

The short diagnostic ("short assessment") saves its progress and resumes the same
attempt at the question where the learner stopped, after navigating to another screen,
a refresh or reopening the site, and a failed save can be retried safely
(DEC-35 item 07, a bug the learner hit).

## Background

DEC-35 item 07 (`docs/decisions.md`). The learner answered a few diagnostic questions,
opened the Dictionary, came back, and the diagnostic restarted at question 1; answering
again showed "Saving failed" with a retry button that kept failing.

Root cause (confirmed in the code):

1. `src/screens/Diagnosis.tsx` keeps `index`, `results` and the per-exercise
   `operationIds` only in component state. Leaving the route unmounts it, so it restarts
   at question 1 with fresh operation ids.
2. `allocate_opportunity` (`supabase/migrations/20261211000200_attempts.sql`) returns the
   existing opportunity for the same `(local_day, task_slot_id "diagnosis|<itemId>",
   attempt_ordinal 1)`.
3. `submit_attempt` then raises `already_answered` (a different operation id already
   answered it). `GameShell` shows `games.error` and every retry repeats the same error.
   `src/screens/Play.tsx` already handles `already_answered`; Diagnosis does not.

## Decisions (do not reopen)

1. New module `src/learning/assessmentSession.ts`: a small, reusable session store for
   assessments (the diagnostic now, the end-of-day assessment in a later sprint). A
   session is keyed by `(scope, assessmentId, localDay)`, where `scope` is `"demo"` in
   demo mode and `"account"` otherwise (the client has no user id). `App`'s sign-out
   handler deletes every assessment-session key, so another account on the same browser
   never inherits a session. In demo mode the memory store is recreated on each page
   load, so a demo session found at startup whose saved results the store does not hold
   is discarded and started fresh; for the diagnostic,
   `assessmentId` is `"diagnosis"` and `localDay` is the Israel study day from
   `store.serverNow()` (same rule as the server's `local_day`). It saves the question
   order (exercise ids), the current index, each question's operation id, the per-question
   results already saved, and the answer being submitted (pending), in `localStorage`
   under one key per session. Missing or broken storage (private mode, quota, JSON
   error) falls back to in-memory only and never throws to the UI. Sessions older than
   the current local day are ignored and removed.
2. Diagnosis creates or resumes the session on mount: the same order, the first
   unanswered question, the same operation id for a question already attempted, and the
   results saved so far (so the summary at the end counts them). `App.tsx` mounts
   `<Diagnosis key={pack.packId}>`, and the pack can change after mount (unlocks load
   asynchronously, so a refresh first mounts with the Switzerland-only pack). The saved
   order wins: ids missing from the current pack are dropped, new pack items that the
   diagnostic would select are appended, and all per-question state is keyed by exercise
   id. Writes to the session are read-modify-write of the latest stored value, so two
   mounts in quick succession do not overwrite each other's progress.
2a. On resume, a question that has a pending answer is never asked again: it is
   resubmitted with the saved response and the same operation id (a lost reply after a
   successful save then returns the original attempt), or shown in the error/retry
   state if that resubmission fails. `GameShell` gets an optional prop to start in that
   state (allowed by Decision 6).
3. A question whose save returns `already_answered` and that this session recorded as
   saved counts as saved. One that this session did not record (answered in another tab
   or device) is skipped: it is marked "answered elsewhere", is not asked again, and is
   left out of the summary counts. Never show `games.error` for `already_answered`.
4. Retry is safe: the retry reuses the same operation id and the same response (the
   pending answer stays saved until the store confirms). While a save is in flight the
   learner cannot submit again (no second confidence click, no double save). A failure
   is shown as a failure (`games.error`) and never as saved; the result is added to the
   session only after the store resolves.
5. When the diagnostic finishes (or the learner stops and sees the report), the session
   is marked finished; opening the diagnostic again the same day shows the report of
   that session instead of restarting. A new local day starts a new session.
6. Keep `GameShell`'s public props backward compatible for Play; any new prop is
   optional.
7. Hebrew strings only in `src/locales/he/*.json`; add keys only if needed (for example a
   short note that a question was answered elsewhere).

## Acceptance criteria

1. Test: answer two diagnostic questions, navigate to the Dictionary route and back
   (App-level or by unmounting and remounting Diagnosis with the same store), and the
   third question is shown; finishing reports all answered questions.
2. Test: a remount with a fresh React tree but the same `localStorage` (stands in for a
   refresh or reopening) resumes at the same question with the same order.
3. Test: wrap the store and record `submitAttempt` calls; the first call rejects
   (StoreError `offline` or `unknown`), the error and retry button are shown, the retry
   uses the same `operationId` and `opportunityId`, there is exactly one successful
   submission, and a later `submitAttempt` for that opportunity with a new operation id
   rejects with `already_answered`.
4. Test: `already_answered` for a question this session saved is treated as saved (this
   case may use a stub store that rejects with `StoreError("already_answered")`, since the
   real stores return the original attempt for the same operation id); for a question
   the session never saved (the memory store, with the question first answered through
   `recordAnswer` under a different operation id), the question is skipped without an
   error and left out of the summary.
4a. Test: after a remount with a different pack (Switzerland-only first, then the
   combined pack), the saved order and answers are kept and the new items are appended.
4b. Test: a pending answer saved before a remount is resubmitted, not asked again.
5. Test: saving is disabled while a save is in flight (a second click does not call
   `submitAttempt` again).
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If a required fix falls outside them (for
  example the database functions), stop and report it.
- Never weaken a test to hide a regression. No new runtime dependencies.
- Do not commit; the harness owns commits.
