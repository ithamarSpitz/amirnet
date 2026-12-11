---
id: S07-T8
stage: 3
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S07-T4
  - S07-T5
allowed_paths:
  - src/screens/Readiness.tsx
  - src/screens/readiness.test.tsx
  - src/locales/he/readiness.json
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

A Readiness screen shows what the learner's simulations actually measured, with counts
and no invented score.

## Background

Spec §8.2 and §2.1 reporting: never combine measures into an unexplained readiness %;
insufficient data shows "not enough data"; no estimated score (calibration is a
blocker); invalid simulations are explained and kept separate; levels are not
aggregated as equivalent. S07-T4 `readinessSummary`, `formatRatio` and
`MIN_VALID_SIMULATIONS` in `src/sim/report.ts`, `readinessValid` in `engine.ts`; S07-T5
`SimStore.listSessions()` in `src/sim/simStore.ts`.

## Decisions (do not reopen)

0. New files: `src/screens/Readiness.tsx`, `src/screens/readiness.test.tsx`,
   `src/locales/he/readiness.json` (`readiness.*` keys).
1. `Readiness({ store, bank })` loads `listSessions()` once and shows:
   - valid readiness simulations: N of `MIN_VALID_SIMULATIONS` needed; below it a
     "not enough data yet" line;
   - per section type (sentence completion, reading, restatement): correct/allocated
     and correct/answered as `formatRatio` text, each `null` shown as "not measured";
   - a list of other simulations (practice or invalid) with date, mode and the reasons
     in Hebrew labels (`practice_mode`, `not_finished`, `incomplete`, `network_loss`,
     `device`, `aid`, `exposure`, `pause`);
   - a fixed note that this is a self-measure, not a proctored test and not an exam
     score.
2. Loading and error states: a loading line, and on error the existing `app.error`
   style alert with a retry button.
3. Per-section answer data needs the bank to compute correctness of saved answers only
   if `outcome` is missing; use the stored `outcome` first.
4. Brief-check answers:
   - The screen builds the `readinessSummary` input (S07-T4 Brief-check answers) from `SimSessionFull`: correct = stored `outcome` `correct`; allocated = the bank section's question count, else the `CORE_PLAN` count for that position.
   - Use new `readiness.error` and `readiness.retry` keys with the same alert-plus-button pattern.
   - Under each type, show one line per level from `byTypeLevel`; never one merged figure across levels without its per-level lines.
   - Active sessions appear in the other list with `not_finished`.
   - The ban on "score" is on the English word only; Hebrew text may say it is not an exam score.

## Acceptance criteria

1. `readiness.test.tsx` (memory sim store seeded through its commands, fake clock):
   with no sessions it shows "not enough data" and "not measured"; with one valid
   readiness run it shows 1 of 3 and the counts; a practice run appears only in the
   other list with its reason.
2. No rendered text contains `%` or the word score (English) and the component never
   computes a percentage.
3. A store whose `listSessions` rejects shows the alert; retry loads again.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
