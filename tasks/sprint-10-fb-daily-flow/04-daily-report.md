---
id: S10-T4
stage: 4
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S10-T3
allowed_paths:
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/learning/practiceAgain.ts
  - src/learning/practiceAgain.test.ts
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/screens/DayAssessment.tsx
  - src/screens/Play.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/app/router.ts
  - src/app/router.test.ts
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/report.json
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

Right after the end-of-day assessment the learner sees a short report of that learning
day, then chooses "practise this day again" or "start the next learning day"
(DEC-35 items 08 and 09).

## Background

DEC-35 items 08 and 09. S10-T1: learning days, `listPlanAttempts(planId)`,
`listLearningDays()`, `startNextLearningDay`. S10-T2: same-day recall (phase `initial`,
`gen:recall:*`). S10-T3: the end-of-day assessment (`assess:<planId>`, phase `practice`)
and a minimal summary that this task replaces. Mastery: `evaluateSense` in
`src/core/mastery.ts`.

## Decisions (do not reopen)

1. `src/learning/dailyReport.ts` computes the report from `listPlanAttempts(planId)` and
   the pack: words studied (senses of learn tasks), independent recall (the same-day
   recall and assessment typed items, unaided and correct), the assessment score, strengths
   (senses all correct), recurring errors (senses or skills with two or more wrong
   answers that day), and words that still need practice (any sense with a wrong or
   aided answer in the same-day recall or the assessment). Only the plan's tasks, the
   same-day recall and the assessment count; practice-round answers are shown as their
   own line ("practice rounds: n correct of m") and do not change strengths, errors or
   the score. Days created before this sprint have no plan-prefixed attempts: their
   report shows "no detail recorded" instead of empty numbers. Same-day results are labelled
   as same-day; long-term status comes only from `evaluateSense` (for example "not yet
   confirmed by a later check") and is shown separately. The report is computed, not
   stored, so any past learning day can be shown again (route `report/<seq>`).
2. The report screen replaces the S10-T3 summary and ends with two buttons:
   - "Practise this day again": a practice round on the same words with new questions
     where possible (generated items and batch exercises not used in this day's tasks or
     assessment, never an unseen family a delayed check still needs), weak words first,
     recorded with phase `practice` under slot `<planId>:practice<round>|<itemId>`; the
     round number is one more than the highest round found in `listPlanAttempts`, and a
     round is an assessment session (`practice:<planId>:<round>`) so a refresh mid-round
     resumes it. Batch exercises are used only from families already seen (from
     `listSeenFamilies()`), never an unseen family. It
     never changes completed tasks, the assessment result or `assessed_at`. After a round,
     show the report again (with the round's result added).
   - "Start the next learning day": `startNextLearningDay`, then Today.
3. Remove the temporary "next learning day" button from Today; Today with an assessed
   current day shows a link to its report.

## Acceptance criteria

1. Unit tests for the report on a fixture of attempts (all fields, same-day vs long-term
   separation, recurring errors threshold).
2. Practice-again test: the round uses no exercise shown that day when an alternative
   exists, puts weak words first, and leaves the plan, the assessment attempts and
   `assessed_at` unchanged.
3. Next-day test: from the report, starting the next learning day the same calendar day
   creates `seq + 1` and opens Today on it.
4. `report/<seq>` shows a past day's report.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
