---
id: S10-T5
stage: 5
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S10-T4
allowed_paths:
  - src/learning/progress.ts
  - src/learning/progress.test.ts
  - src/screens/Progress.tsx
  - src/screens/Progress.test.tsx
  - src/app/router.ts
  - src/app/router.test.ts
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/progress.json
  - src/locales/he/nav.json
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

A Progress tab in the main navigation shows the learner's cumulative progress since she
started and gives access to every past daily report (DEC-35 item 10).

## Background

DEC-35 item 10. S10-T1: `listLearningDays()`, `listPlanAttempts(planId)`. S10-T4: the
daily report (`src/learning/dailyReport.ts`, route `report/<seq>`). Mastery:
`evaluateSense` (`src/core/mastery.ts`). Navigation: `NAV` in `src/App.tsx`; routes in
`src/app/router.ts`. The Readiness page and weekly reporting stay unchanged.

## Decisions (do not reopen)

1. Route `progress`, nav key `nav.progress` (the Hebrew label already exists in
   `src/locales/he/nav.json`; use it unchanged), placed right after Today in `NAV`.
2. `src/learning/progress.ts` computes, from `listLearningDays`, the evidence events and
   the daily reports: completed (assessed) learning days; words studied; words with
   confirmed long-term mastery (from `evaluateSense`, labelled as such); words due or
   needing review; assessment score per learning day; improvement over time (the score
   trend over the last learning days, shown as a simple list or bar row, no chart
   library); recurring error patterns (the recurring errors from the daily reports,
   aggregated; S11 adds spelling patterns here later); and a list of past learning days
   linking to `report/<seq>`.
3. Works with zero learning days (an empty, friendly state) and offline errors like the
   other screens.

## Acceptance criteria

1. Unit tests for `progress.ts` on fixtures (counts, trend, aggregation, empty state).
2. App test: the Progress tab is in the nav, opens the page, and a past day's link opens
   its report.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. No new runtime dependencies. Never weaken a test.
- Do not commit; the harness owns commits.
