---
id: S10-T2
stage: 2
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S10-T1
allowed_paths:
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
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/games/GameShell.tsx
  - src/games/templates.tsx
  - src/games/games.test.tsx
  - src/locales/he/today.json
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

Each new word learned in a learning day gets a second written recall later in the same
day, after unrelated work and never right after the word was shown, and only that later
recall counts as the word's independent initial recall (DEC-35 item 04).

## Background

DEC-35 item 04. A `learn:<senseId>` task (`src/learning/taskExercises.ts`) shows a
comprehension exercise and then a typed recall of the same word, both recorded with phase
`initial`; the typed answer comes moments after the learner saw the word. Delayed checks
(`check:<senseId>`) use only families the learner has never seen (S10-T1 made that
`listSeenFamilies()`, any phase). Each sense has 4-5 batch families and usually two typed
recall exercises; new same-day items must not consume a further batch family.
S10-T1 made plans numbered learning days with plan-scoped task slots and added the task
kind `same_day_recall`. Senses have `lemma`, `pos`, `example` and a Hebrew `gloss`
(`src/content/samplePack.ts`).

## Decisions (do not reopen)

1. New module `src/learning/generatedItems.ts`: runtime exercises built from sense data,
   never written to content files. `genRecall(sense, recallExercise)` is a typed
   exercise: prompt shows the Hebrew gloss (rendered `lang="he" dir="rtl"`, from the
   pack, not a new locale string), the part of speech, the first letter and the letter
   count; `acceptedAnswers` = the lemma plus the `acceptedAnswers` of all that sense's
   batch typed recall exercises, filtered to the same letter count as the lemma. Id `gen:recall:<senseId>`, family
   `<senseId>-gen-recall`, version 1, `evidenceType` `recall`, template `word_factory`.
   Generated families never count as "seen" for the delayed-check family rule.
2. In a learn task the immediate typed exercise is practice: it is recorded with phase
   `practice` (not evidence). The comprehension exercise keeps phase `initial`.
3. The planner adds one `same_day_recall` task (`recall:<senseId>`) per learn task in the
   same plan, placed after at least two other tasks that do not involve that sense; if a
   plan is too short for that, after all other tasks except the end-of-day assessment
   (S10-T3). It records `genRecall` with phase `initial` and evidence type `recall`, so
   the existing mastery rules give initial recall evidence only from it.
4. Exposure rule: if any task between the learn task and the recall task shows the
   target word (its lemma in a prompt, passage or option, or a match pair), the recall
   task moves to after that task plus one more unrelated task. At run time Play decides
   the next task itself when one finishes (it has the pack): if the next pending task is
   a recall whose word was shown by the task just finished in this session, it runs the
   next unrelated pending task first. After a reload there is no "just finished" task,
   so the planned order applies.
6. Prompt rendering: `GameShell`/`templates.tsx` gain support for a Hebrew cue in typed
   and choice prompts (an optional field rendered `lang="he" dir="rtl"`), used here and
   by the S10-T3 assessment. Fixed prompt text comes from `src/locales/he/games.json`
   through `t()`; the gloss itself comes from the pack.
5. A hint used in the recall makes it aided, as today. The recall does not replace the
   delayed checks on later days.

## Acceptance criteria

1. Unit tests for `genRecall`: prompt content, accepted answers, ids/families, and that
   generated families are ignored by the delayed-check family rule.
2. Planner tests: every learn task has exactly one later `same_day_recall` with at least
   two unrelated tasks between when the plan allows; the exposure rule moves it.
3. Play/learning tests: the immediate typed answer is stored with phase `practice`; the
   later recall with phase `initial`; a sense whose only recall is the immediate one does
   not reach `initial_evidence`; one with a correct unaided later recall does.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**` and pack Hebrew data. Never weaken a test.
- Do not commit; the harness owns commits.
