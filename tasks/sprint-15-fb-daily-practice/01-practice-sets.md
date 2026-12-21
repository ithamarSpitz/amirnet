---
id: S15-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/learning/practiceSet.ts
  - src/learning/practiceSet.test.ts
  - src/learning/generatedItems.ts
  - src/learning/generatedItems.test.ts
  - src/locales/he/play.json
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

A pure engine that turns the day's planned practice questions into sets of 10 and
applies the writing helper (02), the daily writing streak (03) and the edge cases
of DEC-37, rebuilding all state from the answer history (DEC-37 items 01-03).

## Background

Today each plan task is played alone (`src/screens/Play.tsx`) and has 1-4 items from
`exercisesForTask` (`src/learning/taskExercises.ts`); the learner goes back home after
every task. Answers are stored per item as plan attempts (slot
`${planId}:${taskId}|...`, item id, outcome, aided, phase). Generated items live in
`src/learning/generatedItems.ts` (`genRecall`, `genGlossChoice`, ...). S15-T3 wires this
engine into Play and Today; this task is the pure logic and its tests only.

## Decisions (do not reopen)

1. New module `src/learning/practiceSet.ts`, pure (no store, no clock reads). Input: the
   current plan's ordered set questions, built from its `learn:`, `check:`, `recall:`,
   `spell:` and `transfer:` tasks in plan order (one question per item, with task id,
   exercise, phase); the ordered answer history of the current plan and of the
   previous learning day's plan (item id, sense ids, exercise kind, outcome,
   confidence, aided, source: planned / helper / rewrite / filler / replacement); and
   meaning-practice candidates (today's words, then other studied words). Output: the
   current set number, position "N of 10", the next question (or set end / plan end),
   which planned questions are dropped or done, and the per-word writing state.
2. Sets: answered set questions of the plan are counted in order. Set k holds questions
   10(k-1)+1 .. 10k; position = answered in set + 1. Reload or exit then reopen resumes
   at the next unanswered position. After the 10th answer the set ends; no 11th question.
   Games, the day assessment and simulations are not set questions.
3. Writing attempt for 02 (trigger): any unaided typed answer whose key is the word,
   including the typed practice item right after a learn task; hinted answers and
   game answers are ignored. 2 wrong in a row for a word make a helper due.
4. Helper: the next question is a new generated item `genMeaningHelper(sense, others)`
   (id `gen:helper:<senseId>`, family `<senseId>-gen-helper`, kind choice, the English
   lemma shown, choose its Hebrew gloss among up to 4 glosses, phase `practice`,
   evidence type `comprehension`, recorded aided). It is never a success and restarts
   the word's wrong count. Then exactly 3 questions on other words, then an unaided
   rewrite of the word (`genRecall`-style typed item with the Hebrew gloss as cue and no
   first letter or hint, id `gen:rewrite:<senseId>`, phase `practice`). If it is wrong
   twice in a row again, the helper cycle repeats.
5. Streak (03): per word per learning day, count unaided correct typed answers in a row,
   excluding the learn-task practice item and hinted answers; a wrong typed answer
   resets it; meaning answers and other words do not change it. At 2, every remaining
   writing question on that word today (planned typed items, rewrites, spelling items) is
   dropped. `check:` items are exempt (delayed checks are evidence, never dropped).
   Meaning questions on the word may continue.
6. Edge cases (DEC-37): helper and rewrite each take one of the 10 places. If the set
   ends before the cycle finishes, the next step and the remaining gap carry to the next
   set and, if needed, to the first set of the next learning day's plan. A dropped
   planned question is replaced so the set keeps 10: first by a carried rewrite that is
   due, else by the next planned question, else a meaning-practice filler. When several
   words wait for a place, the longest-waiting word goes first; the 3-question gap is
   never shortened. When the plan runs out mid-set, fill with meaning practice
   (`genGlossChoice`) of today's words not dropped by anything, then other studied
   words; with no words at all the last set is shorter.
7. Locale keys for the helper prompt in `play.json` (Hebrew only there).

## Acceptance criteria (tests in `practiceSet.test.ts`)

1. 01: answer 4, rebuild from history: position 5 of 10; after the 10th answer the set
   ends with no further question.
2. 02: the second wrong writing at question 4: question 5 is the helper with the word
   shown, 6-8 are other words, 9 is the unaided rewrite. The helper never counts as a
   success; after it two more wrong writings bring another helper.
3. 03: correct at the end of one set and correct in the next set the same day: no more
   writing questions on the word that day, also after rebuilding from history; planned
   ones are dropped and replaced. Correct, wrong, correct needs one more correct. A
   delayed check on the word is not dropped. The learn-task practice item and hinted
   answers do not count for the streak but the learn-task item counts for the 02 trigger.
4. Combined: the second wrong at question 8: 9 is the helper, 10 another word, the set
   ends; the next set (also next day's plan) starts with 2 other-word questions and
   question 3 is the rewrite.
5. Replacement: two waiting words; the longer-waiting goes first; no gap under 3.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
