---
id: S07-T6
stage: 3
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S07-T1
  - S07-T4
  - S07-T5
allowed_paths:
  - src/sim/simSession.ts
  - src/sim/simSession.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

One simulation session object runs a whole simulation: it picks each section, keeps the
server deadline, saves every answer, moves on or expires, survives a refresh, records
disqualifications, and produces the error analysis at the end.

## Background

S07-T1 `src/sim/bank.ts` (`SimBank`), S07-T4 `src/sim/engine.ts` and `report.ts`
(pure rules), S07-T5 `src/sim/simStore.ts` (`SimStore`, memory store). Spec §8 and
DEC-31. `src/drafts/draftSession.ts` (S06-T5) is the style model: a factory returning
an object with `subscribe`, a state snapshot and commands, with injectable `now` and
`schedule`.

## Decisions (do not reopen)

0. New files: `src/sim/simSession.ts` and `src/sim/simSession.test.ts`.
1. `createSimSession({ store, bank, mode, now?, schedule?, online? })`.
   `schedule(fn, ms)` returns a cancel function (default `setTimeout`); `online`
   gives `{ isOnline(): boolean; subscribe(fn): unsubscribe }` (default
   `navigator.onLine` and window events).
2. State `{ phase, mode, sessionId, position, section, answers, flagged, deadlineAt,
   remainingMs, report, error, disqualified }` with `phase` one of `preflight`,
   `no_inventory`, `in_section`, `finished`, `error`. Commands: `begin()`,
   `answer(questionId, choice)`, `toggleFlag(questionId)`, `moveOn()`, `pause()`,
   `resume()`, `abandon()`, `close()`.
3. `init()` (called by the factory): load `getActive()`; if one exists, resume it at
   its open section with the stored deadline and answers (refresh does not reset time).
   Else, if `!hasFreshInventory(bank.sections, exposedSectionIds())`, phase
   `no_inventory`; else `preflight`.
4. `begin()` starts with `ALGORITHM`, `DEFAULT_PROFILE` id and version and the bank
   version, then opens position 1. Each open picks `pickSection(type from CORE_PLAN,
   nextLevel(closed sections so far))`; `null` → abandon the session and phase
   `no_inventory`.
5. Clock: server offset = `serverNow() − now()` measured at init and after each open;
   `remainingMs` updates every second via `schedule`; at 0 the session calls
   `closeSection` (reason comes from the server) and opens the next position, or
   finishes after position 6.
6. `answer` updates local state at once and calls `saveAnswer` with the outcome
   computed from the bank; `section_closed` triggers the expiry path. `moveOn` is a
   no-op unless `canMoveOn`. Going back within the section is just answering an
   earlier question again; there is no going back to a closed section.
7. Readiness mode: going offline starts a timer; back online before
   `NETWORK_LOSS_MS` does nothing; reaching it calls `disqualify(network_loss)` once.
   `pause()` is allowed in both modes (the server disqualifies readiness).
8. On finish: `report` = `errorAnalysis` of the closed sections with the bank's
   questions and the saved answers, plus `readinessValid` for this session.
9. Brief-check answers:
   - The object exposes `subscribe(fn) => unsubscribe` and `getState()`.
   - S07-T5 is merged before this task (stage 3); the store input objects use the camelCase of the SQL `p_` names.
   - State also has `paused: boolean`. While paused the ticker stops and `remainingMs` is the session's `pausedRemainingMs` (also after a refresh). `answer` while paused does nothing.
   - `createSimSession`'s `mode` is optional (default `practice`); `begin(mode?)` sets it. A resumed session uses its stored mode.
   - Add a `disqualify(reason)` command that passes through to the store (for `device` or `aid`).
   - `abandon()` finishes with abandon, then runs `init()` again (phase `preflight` or `no_inventory`). `close()` only disposes timers and listeners.
   - `DEFAULT_PROFILE` has `id` and `version`. `CORE_PLAN` is an array ordered by position with `{ position, type, questions, minutes }`; the six total 23 questions.
   - The session advances on either close reason. `state.section` is the bank `SimSection` (with passage and questions).
   - `no_inventory` applies both at init and when `pickSection` returns `null` mid-run (abandon first).

## Acceptance criteria

1. `simSession.test.ts` with the memory store, a fixture bank built in the test (shapes
   from `bank.ts`, enough for every level) and fake time: a full practice run through
   six sections ends `finished` with a report whose allocated count is 23.
2. All correct answers move the second section to level 3; all wrong moves it to 1.
3. Letting the clock pass the deadline closes the section as expired with its
   unanswered questions counted, and opens the next position.
4. A new session object over the same store resumes with the same deadline and saved
   answers.
5. In readiness mode, 31 seconds offline adds `network_loss` once and 10 seconds does
   not; with an exposed inventory the phase is `no_inventory`, never a repeat section.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
