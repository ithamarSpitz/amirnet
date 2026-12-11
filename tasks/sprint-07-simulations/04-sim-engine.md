---
id: S07-T4
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/sim/engine.ts
  - src/sim/engine.test.ts
  - src/sim/report.ts
  - src/sim/report.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
  - docs/spec/02-exam-profile.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Pure functions choose each simulation section's level, check inventory and validity,
and turn a finished simulation into an honest error analysis and readiness summary.

## Background

Spec §8.2 and §2.1, DEC-31. Branching (E, experimental, not the NITE algorithm): the
first section is medium; each next section's level follows the cumulative rate over all
closed sections; the denominator is every allocated question in closed sections,
including unanswered. Example: 3 correct, 1 wrong, 2 unanswered = 3/6 for branching and
3/4 conditional accuracy. The exam profile is `DEFAULT_PROFILE` in
`src/core/examProfile.ts`. Readiness counts only desktop, continuous, undisqualified
readiness simulations; a zero denominator is "not measured"; below the minimum sample
the summary says "not enough data"; never a readiness % or an estimated score.

## Decisions (do not reopen)

0. New files: `src/sim/engine.ts`, `src/sim/engine.test.ts`, `src/sim/report.ts`,
   `src/sim/report.test.ts`. Both modules are pure (no I/O, no clock, no React) and
   define their own minimal input types (structural; do not import the bank module).
1. `engine.ts`:
   - `ALGORITHM = "branch-e1"`, `FIRST_LEVEL = 2`, `NETWORK_LOSS_MS = 30_000`,
     `CORE_PLAN` = the six core positions with type, question count and minutes, taken
     from `DEFAULT_PROFILE.core` of the exam profile module named in Background (sentence completion maps
     to `sentence_completion`, and so on).
   - `nextLevel(closed: { level: 1|2|3; correct: number; allocated: number }[]): 1|2|3`:
     empty → 2; else rate = sum correct / sum allocated; rate < 0.5 → last level − 1,
     rate > 0.8 → last level + 1, else last level; clamped to 1–3; allocated 0 → stay.
   - `pickSection(sections, type, level, exposed: ReadonlySet<string>)`: the first
     section by id order with that type and level whose id is not exposed, else `null`.
   - `hasFreshInventory(sections, exposed)`: true only when each level has at least 3
     unexposed `sentence_completion`, 1 `reading` and 2 `restatement` sections (any
     path can finish without a repeat).
   - `canMoveOn(questionIds, answers: Record<string, number | null>)`: every question
     has a non-null answer.
   - `remainingMs(deadline: Date, serverNow: Date)`: `max(0, deadline − now)`.
   - `readinessDeviceOk({ confirmedDesktop, finePointer })`: both true.
   - `primaryStatus(flags: { invalid?, unanswered?, assisted?, undecided?, correct? })`:
     precedence invalid → unanswered → assisted → undecided → `independent_correct` /
     `independent_wrong`.
   - `readinessValid(session: { mode; status; disqualified: string[]; closedPositions:
     number })`: mode `readiness`, status `finished`, no disqualification, 6 closed.
2. `report.ts`:
   - `errorAnalysis(input)` where input lists each closed section `{ position, type,
     level, questions: { id, answer }[] }` and answers `Record<questionId, choice |
     null>`. Returns per section and per type-and-level: `allocated`, `answered`,
     `correct`, `wrong`, `unanswered`, `branching: { num, den }` (correct over
     allocated) and `conditional: { num, den } | null` (correct over answered; null when
     nothing was answered). Also `wrongItems: { questionId, chosen: number | null,
     answer }[]`, including unanswered ones.
   - `MIN_VALID_SIMULATIONS = 3` (E, to calibrate).
   - `readinessSummary(sessions)` → `{ validCount, enoughData, byType: per type
     `{ allocated, correct, answered }` over valid sessions only, invalid: { sessionId,
     reasons: string[] }[] }`, where a non-valid session's reasons are its
     `disqualified` list plus `practice_mode`, `not_finished` or `incomplete` as they
     apply. Never returns a percentage or score field.
   - `formatRatio({ num, den })` → `"3/6"`; a zero denominator → `null`, which the UI
     shows as "not measured".
3. Brief-check answers:
   - `readinessSummary(sessions)` input: `{ sessionId, mode, status, disqualified: string[], closedPositions, sections: { type, level, allocated, correct, answered }[] }[]`. It also returns `byTypeLevel`: an array of `{ type, level, allocated, correct, answered }` over valid sessions, so the UI never has to merge levels.
   - Per type-and-level results in `errorAnalysis` are an array of `{ type, level, ... }`.
   - `primaryStatus` returns `"invalid" | "unanswered" | "assisted" | "undecided" | "independent_correct" | "independent_wrong"`.
   - "Last level" is the level of the last element of `closed`.
   - Invalid reasons: `disqualified` entries first, then `practice_mode`, `not_finished`, `incomplete`; no duplicates.
   - Importing `DEFAULT_PROFILE` is allowed; the modules stay pure (no I/O, clock or React).

## Acceptance criteria

1. `engine.test.ts`: first level 2; 3/6 stays, 2/6 goes down, 5/6 goes up; clamps at
   1 and 3; the rate is cumulative over all closed sections, not only the last;
   `pickSection` skips exposed ids and returns `null` when the level is used up;
   `hasFreshInventory` false when one level lacks a reading section; `primaryStatus`
   follows the precedence with overlapping flags.
2. `report.test.ts`: the spec example (3 correct, 1 wrong, 2 unanswered) gives
   branching 3/6 and conditional 3/4; nothing answered gives conditional `null`;
   `readinessSummary` counts only valid sessions, lists invalid ones with reasons, and
   `enoughData` is false below 3; no returned object has a key matching `/percent|score/i`.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
