---
id: S11-T4
stage: 3
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S11-T3
allowed_paths:
  - src/learning/spellingPractice.ts
  - src/learning/spellingPractice.test.ts
  - src/learning/generatedItems.ts
  - src/learning/generatedItems.test.ts
  - src/learning/taskExercises.ts
  - src/learning/taskExercises.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/games/GameShell.tsx
  - src/games/templates.tsx
  - src/games/games.test.tsx
  - src/screens/Today.tsx
  - src/App.tsx
  - src/App.test.tsx
  - src/screens/today.test.tsx
  - src/locales/he/spelling.json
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

When a spelling pattern is supported by repeated evidence, the daily plan explains the
rule and adds targeted practice on it; on a later day it tests the rule on words that
were not practised, without hints or the rule, to see whether the learner applies it
(DEC-35 item 05).

## Background

S11-T3 added `analyseSpelling` (`src/learning/spellingPatterns.ts`) with a status per
pattern category, the per-day trend and transfer results, and `spelling.json` with
`name.<category>` and `rule.<category>.short`. S11-T2 added the task kinds
`spelling_practice` and `spelling_transfer` (SQL and `TaskKind`). Plans are built in
`buildNextTasks` (`src/learning/planToday.ts`) through `buildDailyPlan`
(`src/core/planner.ts`); a task's exercises come only from its id in
`exercisesForTask` (`src/learning/taskExercises.ts`), so the chosen words must be in the
id. Generated items live in `src/learning/generatedItems.ts`; its `GEN_FAMILY` pattern
keeps generated families out of the delayed-check "seen" rule. Recall and assessment
tasks are own-day kinds (`OWN_DAY_KINDS`) and are never carried to a later day. The end-of-day
assessment task is always last.

## Decisions (do not reopen)

0. Inputs: `buildNextTasks`/`planCurrent`/`startNextLearningDay` get one more optional
   argument, a lemma lookup by sense id over all packs (built the way `contentShows`
   builds its data in `Today.tsx`), passed from both Today and `src/App.tsx` (the
   daily report's "start next day" button). Without it no spelling tasks are planned.
   "Practice finished on day d" means the `spell:<category>:` plan task of day d has
   status `done` (same rule as S11-T3).
1. Practice task `spell:<category>:<senseId>+<senseId>+...` (kind `spelling_practice`, 4
   minutes). At most one per learning day, added when a category's status is `supported`
   or `practising` (never `possible`, `none` or `resolved`). Pick the category with the
   most rows in the 30-day window that was not practised on the previous learning day;
   ties by `PATTERN_CATEGORIES` order. Words: 3 or 4 senses the learner has studied
   before this plan, whose lemma `patternApplies`, not learned or assessed in this plan;
   prefer senses with a row of that category, then others. Fewer than 2 such senses: no
   task.
2. Play shows a rule card first for a practice task: `spelling.rule.<category>.title`
   and `.body` (2-4 sentences: the rule, the main exception if any, and 2 English example
   words not used in the task), then one typed item per sense: `genSpellPractice` with
   the Hebrew gloss, part of speech, first letter and letter count, phase `practice`,
   evidence type `recall`, id `gen:spell-practice:<category>:<senseId>`, family
   `<senseId>-gen-spell`. Feedback after each item shows the correct spelling (after an
   incorrect answer) and the short rule. Hints allowed.
3. Transfer task `transfer:<category>:<senseId>+<senseId>` (kind `spelling_transfer`, 2
   minutes): added on a learning day after a day with a finished practice of that
   category, while its status is `practising`; at most one per day, not on the same day
   as a practice of the same category. Words: 2 studied senses whose lemma
   `patternApplies`, never used in any practice of that category (by item id), with no row
   of that category in the window, not learned or assessed in this plan; prefer senses
   first studied after the category became supported. Fewer than 2: no task.
4. Transfer items (`genSpellTransfer`): the Hebrew gloss and part of speech only; no
   first letter, no letter count, no hint button, no rule card, no rule in feedback (Play
   passes no `spellingNote` for `transfer:` tasks). After an incorrect answer the feedback
   shows the correct spelling (transfer words are never reused for that category).
   Phase `practice`, evidence type `recall`, aided false, id
   `gen:spell-transfer:<category>:<senseId>`, family `<senseId>-gen-spell`.
5. Placement and budget (`buildDailyPlan`): spelling tasks are a new step after step (d).
   `ofKind` must pick up both kinds. Normally they are added only when nothing is
   carried over, every obligation fitted, and they fit the remaining time budget.
   Exception (guarantee): a category with status `supported` or `practising` must get a
   practice task within 3 learning days. Its practice is *due* when no practice of it
   was planned on the previous 2 learning days and it became supported (first learning
   day with status `supported`) at least 2 learning days ago or has been practised
   before; among due categories the one with the oldest last practice wins. A due
   practice is always added: if it does not fit, new-material tasks
   (`unassigned_new_sense`, then `unassigned_new_skill`) are removed from the end of the
   plan and deferred with reason `over_budget` until it fits; if it still does not fit,
   it is added anyway. It never removes carried, prior, obligation, simulation, recall or
   assessment tasks. Transfer tasks get no such exception. With more than 3 supported
   categories at once, the rotation covers them in oldest-first order.
   Spelling tasks are inserted after `withSameDayRecalls` has placed the recalls, and
   before the assessment; when both exist, the transfer task comes before the practice
   task. Spelling tasks alone never create an assessment (the `hasStudy` rule stays).
   Their words are not today's new words, so they do not move same-day recalls;
   `sensesShownBy` reports the practice words (the rule card and feedback show them)
   and nothing for transfer.
6. Both kinds join `OWN_DAY_KINDS` (never carried). They count as tasks for the "all
   tasks done" check before the assessment, like the other tasks.
7. Extend `GEN_FAMILY` with `spell`. `buildNextTasks` in `planToday.ts` (the planner
   stays pure) reads `listSpellingErrors`, `listLearningDays`, and for each day
   `getPlanBySeq` and `listPlanAttempts`, then calls `analyseSpelling`; if any of those
   reads fails the plan is built without spelling tasks rather than failing.
8. Locale: add `spelling.rule.<category>.title` and `.body` for the eight pattern
   categories,. Rules must be
   correct about English spelling, original, and in plain Hebrew.

## Acceptance criteria

1. Planner/learning tests: plans started from Today and from the daily report's button
   both get spelling tasks when the lemma lookup is given; a supported category adds one practice task with 3-4
   eligible senses; `possible`/`resolved` add none; fewer than 2 eligible senses add
   none; the previous-day rotation; a transfer appears only on a later day than a
   finished practice, with words never practised for that category; placement before the
   assessment, transfer before practice, recalls unchanged; a non-due practice or a
   transfer is skipped when work is carried over, an obligation did not fit, or the
   budget is full; a due practice is still added in those cases, trimming new material
   first and never removing other tasks; over consecutive learning days with a full
   budget, every supported category (up to 3) gets a practice within 3 learning days;
   neither kind is carried.
2. Item tests: practice and transfer item fields, prompts (transfer has no first letter,
   letter count or hint), ids and families; generated spell families are ignored by the
   delayed-check rule.
3. Play tests: the rule card appears before practice items and never in a transfer task;
   no hint button and no rule note in a transfer task; the correct spelling is shown
   after an incorrect practice or transfer answer.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**` and pack Hebrew data. Never weaken a test.
- Do not commit; the harness owns commits.
