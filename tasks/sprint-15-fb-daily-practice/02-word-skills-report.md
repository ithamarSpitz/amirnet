---
id: S15-T2
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/learning/wordSkills.ts
  - src/learning/wordSkills.test.ts
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/locales/he/report.json
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The daily report shows, for each word practised today, a separate meaning status and
spelling status, with totals and a "focus next" (DEC-37 item 04).

## Background

`buildDailyReport` (`src/learning/dailyReport.ts`) and `src/screens/DailyReport.tsx`
show the day's results; `evaluateSense` (`src/core/mastery.ts`) is the combined spec 05
rule over evidence events (recall and comprehension). Exercise kinds: typed, choice,
match.

## Decisions (do not reopen)

1. New pure module `src/learning/wordSkills.ts`: `skillStatus(answers, now)` per word
   and skill, `focusNext(meaning, spelling)`, and `skillTotals(rows)`.
2. Skill of an answer: choice and match items give meaning; typed items give spelling
   (a gloss-cued typed recall counts for spelling only). Resolve the kind from the item
   (pack exercise by id, generated items by their `gen:` prefix). An answer whose item
   kind cannot be resolved, or a stored combined score, counts for neither skill.
3. Status per skill: `knows` = the skill's part of the spec 05 rule is met: one valid
   independent initial evidence of that skill (correct, not guessed, unaided, valid
   item, phase initial or delayed) with no later failure (wrong, or correct but guessed
   and unaided) in that skill. `needs_practice` = unaided answers of that skill exist
   but the rule is not met, or the latest unaided answer of that skill was wrong or
   guessed. `not_checked` = no unaided answer of that skill. Aided answers (hint,
   helper) never change a status.
4. Focus next: knows/knows → periodic reviews; knows/needs → writing; needs/knows →
   meaning; needs/needs → meaning and writing; knows/not_checked → independent spelling
   check; not_checked meaning → meaning check (combine with the spelling focus).
5. Report: a table per word (word, meaning, spelling, focus next) and two total lines,
   each word counted once per measure however often practised. Hebrew text only in
   `report.json`; statuses for the learner use the female forms as the doc does.
6. The existing report parts stay.

## Acceptance criteria

1. Unit test: the doc's five words (beautiful knows/knows, necessary knows/needs,
   environment needs/knows, journey needs/needs, adventure knows/not checked) give
   meaning 3 knows, 2 needs, 0 not checked and spelling 2, 2, 1, and the focus column of
   the doc.
2. A spelling error of `necessary` does not change its meaning status; a correct choice
   item does not change its spelling status; a word answered 3 times counts once.
3. Only an old combined score with no per-skill answers: both `not_checked`.
4. Screen test renders the table and totals.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
