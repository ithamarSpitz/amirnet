---
id: S15-T3
stage: 2
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on:
  - S15-T1
allowed_paths:
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/App.tsx
  - src/App.test.tsx
  - src/app/router.ts
  - src/app/router.test.ts
  - src/learning/attempt.ts
  - src/learning/learning.test.ts
  - src/learning/taskExercises.ts
  - src/learning/taskExercises.test.ts
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/learning/practiceSet.ts
  - src/learning/practiceSet.test.ts
  - src/styles/screens.css
  - src/locales/he/play.json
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

The learner plays practice in sets of 10 questions in a row, with a counter, feedback
and a Next button, and goes home only at the end of a set or by choosing to exit
(DEC-37 item 01, using the S15-T1 engine for items 02 and 03).

## Background

S15-T1 added `src/learning/practiceSet.ts`. Today (`src/screens/Today.tsx`) lists plan
tasks; Play (`src/screens/Play.tsx`) plays one task and calls `onDone` after it.
Answers are saved one by one through `recordAnswer` (`src/learning/attempt.ts`).

## Decisions (do not reopen)

1. Today shows the practice sets ("set k") in place of the separate learn, check,
   recall and spelling tasks; games, the day assessment and simulations stay listed as
   now. A route for the current set replaces per-task routes for those kinds (old task
   links open the current set).
2. The set screen shows "question N of 10" (Hebrew in `play.json`), the question, then
   feedback with a Next button that goes straight to the next question. After the 10th
   feedback the set ends with a summary and a button home. An Exit button is always
   available and returns home; reopening resumes at the next unanswered question.
3. Every answer is saved before the next question shows. Planned items keep their
   existing slots `${planId}:${taskId}|...`; helper, rewrite, filler and replacement
   items use `${planId}:set|<source>:<itemId>` slots and phase `practice`.
   `parseSlot` (`dailyReport.ts`) accepts the new slots as practice. A plan task is
   finished (`finishTask`) when its last item is answered or dropped, so the "all tasks
   done" rule before the day assessment still works.
4. A dropped writing item (S15-T1 rule 03) never shows; a check item is never dropped.
5. State after a reload comes only from saved answers through S15-T1.

## Acceptance criteria

1. Screen test (01): answer 4 questions, exit home, reopen: "question 5 of 10"; after the
   feedback of question 10 the set ends without another question.
2. Screen test (03): a word written correctly at the end of one set and in the next set
   the same day gets no more writing question that day, also after a reload.
3. Screen test (02): two wrong writings bring the helper with the English word shown,
   then other words, then the rewrite.
4. The day assessment still opens after all plan tasks are done; games still play alone.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
