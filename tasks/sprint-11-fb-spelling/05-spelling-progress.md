---
id: S11-T5
stage: 3
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S11-T3
allowed_paths:
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/learning/progress.ts
  - src/learning/progress.test.ts
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/screens/Progress.tsx
  - src/screens/Progress.test.tsx
  - src/locales/he/report.json
  - src/locales/he/progress.json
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

The learner sees their recurring spelling patterns as personalised feedback: in the daily
report for the day, and in the Progress tab over time, with whether the errors decrease
and whether they apply the rule to new words (DEC-35 item 05).

## Background

S11-T3 added `analyseSpelling` (`src/learning/spellingPatterns.ts`): per pattern
category a status (`none`, `possible`, `supported`, `practising`, `resolved`), a
per-day trend series with a verdict (`decreasing`, `steady`, `increasing`,
`insufficient`) and transfer results; `spelling.json` has `name.<category>` and
`rule.<category>.short`. S11-T4 (in parallel with this task) adds tasks with ids
`spell:<category>:...` and `transfer:<category>:...`; their attempts are typed items
`gen:spell-practice:...` and `gen:spell-transfer:...`. The daily report
(`src/learning/dailyReport.ts`, `parseSlot`) classifies slots as task, recall,
assessment or practice; today a `spell:`/`transfer:` slot would fall into "task" and be
counted as study results. Progress (`src/learning/progress.ts`, `src/screens/Progress.tsx`)
already loads every learning day's plan attempts.

## Decisions (do not reopen)

1. `parseSlot` gives `spell:` and `transfer:` tasks a new slot kind `spelling`. Spelling
   slots never count in the day's study, recall or assessment tallies, recurring sense
   errors or "needs practice" lists; they are reported only in the spelling part.
2. Daily report: a "spelling" part listing the categories with status `supported`,
   `practising` or `resolved` with at least one error on that learning day (rows and counts
   by `planId`; name and short rule),
   plus, if a practice or transfer task was done that day, its result (correct of total;
   for transfer, rule applied of counted). Categories that are only `possible` are not
   listed. Wording presents a pattern as a likely difficulty, not a verdict.
3. Progress tab: a "spelling patterns" section, one row per category with status
   `supported`, `practising` or `resolved`: name, status label, the trend verdict with the
   error rate of the last 7 learning days that had applicable attempts (as percentages,
   oldest first), and transfer "applied N of M" when M > 0. With no such category, one
   neutral line saying no recurring spelling pattern was found. No answer text, no
   learner-typed spelling, anywhere.
4. The spelling part is built by a separate function (or from optional `ReportInput`
   fields), so `buildDailyReport`'s existing callers, including `DayAssessment.tsx`
   (not in this task's paths), compile and behave unchanged. `DailyReport.tsx`
   additionally loads `listSpellingErrors`, `listLearningDays` and every day's
   `getPlanBySeq` and `listPlanAttempts` (Progress adds the per-day `getPlanBySeq` too) and a lemma lookup over all packs, then
   calls `analyseSpelling`. If any spelling-only read fails, the rest of the report or
   Progress still shows and the spelling part shows a short "not available" line.
5. A day whose only answered slots are spelling slots still has a report: spelling slots
   count for `hasDetail`, or the spelling part is shown regardless of `hasDetail`.
6. New Hebrew strings only in `report.json` and `progress.json`; category names and rules
   come from `spelling.json` (read-only here).

## Acceptance criteria

1. `parseSlot` and report tests: spelling slots are excluded from the existing tallies
   and lists; the spelling part lists only supported-or-later categories with an error
   that day; practice and transfer results.
2. Progress tests: rows per status, trend percentages and verdict, transfer counts, the
   empty line, and the failure line when `listSpellingErrors` rejects.
3. Screen tests render both parts; a day with only spelling tasks shows the spelling
   part, not "no detail"; `DayAssessment.tsx` still typechecks unchanged.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
