---
id: S11-T3
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S11-T1
  - S11-T2
allowed_paths:
  - src/learning/spellingPatterns.ts
  - src/learning/spellingPatterns.test.ts
  - src/learning/attempt.ts
  - src/learning/learning.test.ts
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/DayAssessment.tsx
  - src/screens/DayAssessment.test.tsx
  - src/games/GameShell.tsx
  - src/games/games.test.tsx
  - src/locales/he/spelling.json
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Record the spelling categories of every wrong typed recall answer, find patterns that
repeated evidence supports (as hypotheses, never from one mistake), measure whether each
pattern's errors decrease over time and whether the learner applies the rule to new
words, and show the pattern's short rule in the answer feedback when it is supported
(DEC-35 item 05).

## Background

S11-T1 added `src/learning/spelling.ts` (`classifySpelling`, `patternApplies`,
`PATTERN_CATEGORIES`). S11-T2 added `recordSpellingError` and `listSpellingErrors`,
which returns `{ recent, counts }`: `recent` rows (last 30 days) carry `opportunityId`,
`senseId`, `planId`, `source` (`study`, `spell_practice`, `spell_transfer`), `aided`,
`categories` (strings), `typo`; `counts` are per learning day (`planId`), `source`,
`aided`, `typo` and `category` (or `all` for the row total), kept long term. It also
added `opportunityId` on `PlanAttempt`. `recordAnswer` (`src/learning/attempt.ts`)
grades, allocates the opportunity and submits the attempt. Plan attempts (kept long
term, with sense ids, item ids, phase, aided and outcome) are read per learning day with
`listLearningDays` + `listPlanAttempts`, as `src/screens/Progress.tsx` does; learning
days are numbered (`seq`) and are not calendar dates. `GameShell.onResult` returns
`Promise<void>`; DayAssessment's resume path re-saves through GameShell. Senses have
`lemma` in the pack. S11-T4 adds practice and transfer tasks whose item ids are
`gen:spell-practice:<category>:<senseId>` and `gen:spell-transfer:<category>:<senseId>`;
this task only reads those ids.

## Decisions (do not reopen)

1. Recording: only for learning-day slots (`input.taskId` starts with `<planId>:`;
   Diagnosis answers record nothing). In `recordAnswer`, after the attempt is confirmed, when the exercise is
   typed, its evidence type is `recall` and the outcome is `incorrect`, classify the
   answer against `acceptedAnswers`. For `kind: "spelling"` call `recordSpellingError`
   with the opportunity id; for `unrelated` record nothing. A failure there retries once
   and is then dropped silently: it never fails the answer, delays the result shown, or
   blocks the task. Its return type does not change. The answer text is never stored,
   logged, put in an error message or kept after the feedback screen.
2. New module `src/learning/spellingPatterns.ts`, pure: `analyseSpelling(input)` where
   input has the `listSpellingErrors` result, the learning days in `seq` order with
   their plan tasks and plan attempts, a lemma lookup by sense id, and the current
   learning day's `seq`. It narrows category strings to `SpellingCategory` (unknown
   ones ignored). Output: one `PatternStatus` per pattern category. "Practice finished on
   day d" means a `spell:<category>:` plan task of day d has status `done`; S11-T4 uses
   the same rule.
3. Hypotheses use only `recent` rows with `typo` false and `source` `study`.
   - `none`: no such row with the category.
   - `possible`: 1 or 2 rows, or all on one sense, or all on one learning day. Never shown
     to the learner as a pattern.
   - `supported`: at least 3 rows across at least 2 senses and 2 learning days.
   - `practising`: supported and a practice of the category finished on some day.
   - `resolved`: practising, the trend is `decreasing` or the last 10 applicable attempts
     (decision 4) have no error of the category, and the last 2 transfer results for it
     are `applied`. The resolution day is the first learning day on which all of this
     held, found by replaying the learning days in order (the module stays stateless).
     After it, the status is `supported` again only from 3 new rows on later learning
     days (same sense/day spread rule); otherwise it stays `resolved`.
4. Trend (long term): per learning day, errors = rows and counts with the category,
   `typo` false, `aided` false, `source` `study`; attempts = unaided typed recall attempts
   on senses whose lemma `patternApplies` for it, excluding `gen:spell-` items (any
   phase, any outcome). Rate = errors / attempts. "Before" is the 14 learning days up to
   and including the first day a practice of the category finished; "after" is the
   later days. With no practice yet, split the days that have applicable attempts into a
   first and second half (the middle day of an odd count goes to the first half). Each
   side needs at least 6 attempts, else `insufficient`. `decreasing` when after <= 0.6 x
   before; `increasing` when after >= 1.25 x before and at least 0.1 higher; else
   `steady`. Expose the per-day series (seq, errors, attempts) for S11-T5.
5. Transfer (does the learner apply the rule to new words without hints): per learning
   day with `gen:spell-transfer:<category>:` attempts (at most one transfer task per day):
   `not_applied` = the number of `spell_transfer` rows/counts containing the category;
   `applied` = correct transfer attempts + (`spell_transfer` row total `all` -
   `not_applied`); incorrect attempts with no row are `unrelated` and excluded. The result
   list is per attempt, oldest first, derived from those numbers, so it is stable after
   rows are folded into counts.
6. Feedback: `GameShell` gets an optional `spellingNote(exercise, diagnosis)` prop that
   returns text or null. On an incorrect typed recall answer GameShell itself calls
   `classifySpelling(exercise.acceptedAnswers, text)` while showing feedback and passes
   the result to `spellingNote`. Play and the day assessment pass a note function that
   returns the category's short rule (`spelling.rule.<category>.short`, with
   `spelling.note.prefix`) only when the diagnosis has a category whose status is
   `supported`, `practising` or `resolved`, worded as a likely pattern, not a verdict.
   Play passes no note for `transfer:` tasks (S11-T4). Otherwise feedback is unchanged.
7. Play and the day assessment load the spelling analysis separately from the task, after
   it is shown. If any of those reads fails, the task plays normally without notes.
8. New locale `src/locales/he/spelling.json` (`src/i18n/index.ts` loads it by glob):
   `spelling.name.<category>` and `spelling.rule.<category>.short` for the eight
   pattern categories, plus `spelling.note.prefix` for the hypothesis wording. Rules must
   be correct about English spelling and mention the main exception where one exists
   (for example ie/ei). English example words go in the text as English.

## Acceptance criteria

1. `analyseSpelling` tests for every status, including: one row is `possible`; three rows
   on one sense stay `possible`; typo rows never count; folded counts count in the trend
   but not in hypotheses; resolution day by replay; staying resolved; re-opening.
2. Trend tests: decreasing, increasing, steady and insufficient, with and without a
   practice day, odd day count; aided rows and practice rows are not counted; the
   denominator counts only applicable unaided typed recall attempts.
3. Transfer tests for applied, not applied and unrelated, with recent rows and with the
   same data folded into counts (same result).
4. Recording tests: a wrong typed recall records categories once with the opportunity
   id; a correct one, an unrelated answer, a comprehension item and a Diagnosis answer
   record nothing; a
   failing `recordSpellingError` still resolves the answer; no store call or log
   receives the answer text (assert on the arguments).
5. GameShell/Play tests: the short rule appears for a supported category and not for a
   `possible` one or in a transfer task; a failing spelling read leaves the task playable.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
