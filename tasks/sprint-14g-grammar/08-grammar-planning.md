---
id: S14g-T8
stage: 3
model_class: hard_worker
timeout_minutes: 180
review: true
allow_protected: false
depends_on:
  - S14g-T1
  - S14g-T9
allowed_paths:
  - supabase/migrations/20261223000100_grammar_tasks.sql
  - src/db/grammarTasks.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/learning/grammarTasks.ts
  - src/learning/grammarTasks.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/learning/taskExercises.ts
  - src/learning/attempt.ts
  - src/learning/taskExercises.test.ts
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
  - src/data/learningStore.ts
  - src/games/gameTasks.ts
  - src/games/gameTasks.test.ts
  - src/games/gameItems.ts
  - src/games/gameItems.test.ts
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/screens/Progress.tsx
  - src/screens/Progress.test.tsx
  - src/screens/Dictionary.tsx
  - src/screens/reference.test.tsx
  - src/screens/DayAssessment.tsx
  - src/screens/DayAssessment.test.tsx
  - src/screens/Journal.test.tsx
  - src/App.tsx
  - src/locales/he/today.json
  - src/locales/he/play.json
  - src/locales/he/report.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/04-content-and-quality.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
  - npm run check:dist
  - npm run check:migrations
---

# Goal

Every learning day teaches grammar: a lesson on the next rule of the current country, a
delayed check of rules taught earlier, and a new lesson when an error recurs; the
grammar games may use taught rules (DEC-36, spec §4.2).

## Background

S14g-T1 added grammar units to the country packs (`src/content/grammar.ts`,
`pack.grammarRules`, `pack.grammarExercises`; the evidence unit of a rule is
`rule:<ruleId>`, never a pack sense). Planning today: `src/learning/planToday.ts` builds
candidate tasks and `buildDailyPlan` (`src/core/planner.ts`) orders and trims them; S12
added games through the `gameFor` callback and the `game` kind (migration
`20261220000100_game_tasks.sql`, `memoryStore.ts:37`). Words: `learn:` = comprehension
(initial) + typed recall (practice), `check:` = an unseen family, recall first
(`src/learning/taskExercises.ts`). Mastery and spaced checks: `evaluateSense`
(`src/core/mastery.ts`). The S13 Today, Play and DailyReport screens show tasks by kind.

## Decisions (do not reopen)

1. Task kinds `grammar_lesson` and `grammar_check`; migration
   `supabase/migrations/20261223000100_grammar_tasks.sql` adds both to the
   `plan_tasks_kind_check` constraint exactly like the game migration (keep every
   existing kind); the same list in `memoryStore.ts`, `TaskKind` and the store types.
   Task ids: `glesson:<ruleId>` (first lesson), `grelesson:<ruleId>` (a lesson again
   after a recurring error), `gcheck:<ruleId>` (delayed check).
2. Which rules: shown grammar rules (reviewed, DEC-32). New lessons (`glesson:`) come
   only from the current country (the last open country, as the theme and Journal
   use), in pack order (stage, unit, file order); `gcheck:` and `grelesson:` cover
   taught rules of every open country, as vocabulary checks do. `combinePacks`
   (`App.tsx:187-201`) builds the multi-country pack from a fixed field list and
   would drop the grammar fields: it joins `grammarRules` and `grammarExercises` too;
   export it and test it in `src/learning/grammarTasks.test.ts` (`App.test.tsx` stays
   unchanged). Planning gets them through a new optional callback/argument passed from
   `App.tsx` and `Today.tsx` like `contentSenses()`; without it no grammar is planned.
   A rule is taught once it has any `rule:<id>` evidence.
3. Per learning day:
   - At most one lesson: `grelesson:` for a taught rule whose last two graded answers
     (any phase, any day) were wrong — read them from `listLearningDays` plus
     `listPlanAttempts` per day (as `loadSpellingInput` does,
     `spellingPractice.ts:72-89`), keep attempts whose `senseIds` include
     `rule:<id>`, order by `submittedAt`, ignore game slots — or whose `evaluateSense`
     state is `learning` or `relearning` with no open cycle (a failure resets the cycle,
     `mastery.ts:75-78,122-127`, so no check would ever be due); else `glesson:` for the next untaught rule. After a
     re-lesson of a rule on learning day s, the rule gets no re-lesson on days s+1 and
     s+2; it may get one again from s+3. Skip a rule whose lesson cannot be built from
     its shown items (it must not block later lessons).
   - At most two `gcheck:` tasks, for taught rules that `evaluateSense` over their
     `rule:` evidence reports due and that have an unseen family left; earliest due
     first.
   - One grammar task is guaranteed when any is available: the earliest-due `gcheck:`,
     else the lesson. When the budget is full, trim new vocabulary material only (as
     the game guarantee does), never checks, recalls, spelling or the assessment; the
     guaranteed task is planned on backlog days too and stays when nothing can be
     trimmed. Other grammar tasks fit the remaining budget.
   - Minutes: lesson 6, check 2. Grammar tasks go after the learn and check tasks and
     before games, spelling and the assessment. Never carried to the next day.
4. Play:
   - `glesson:`/`grelesson:`: first the rule card (Hebrew title and body from the pack,
     the two examples in English, `lang="en" dir="ltr"`, a continue button, like the
     spelling rule card), then three items of that rule, each from a different
     family: one choice comprehension (phase `initial`), one typed recall (phase
     `initial`, so the rule gets its first round of evidence of both types and
     `evaluateSense` can schedule checks, `mastery.ts:84-95`) and one more choice
     (phase `practice`). Lesson items are chosen from families seen before this plan
     (ignore attempts in this plan's slots), so a reload picks the same items.
     `grelesson:` prefers families already seen and never uses an unseen family while a
     seen family of the needed type exists (unseen families are kept for checks, as
     `practiceAgain.ts:81` does). The feedback of every item shows the rule title.
   - `gcheck:`: one item from a family never seen for that rule (recall first), phase
     `delayed`, no rule card. A `gcheck:` with any attempt in this plan's slot has no
     items (closed, as `check:` is, `Play.tsx:128`).
   - Answers are recorded with the existing `recordAnswer` path, so attempts carry
     `senseIds: ["rule:<id>"]`. Hints are off (`hints={false}`) for all grammar
     tasks: the hint shows a sense gloss, which a rule does not have, and would mark
     the answer aided. Grammar tasks pass `showCorrect` (a wrong answer shows
     `acceptedAnswers[0]` or the right option) and no `spellingNote`
     (`Play.tsx:398-400`).
5. `rule:` evidence never reaches vocabulary views: Progress, Dictionary, the day
   assessment, `studiedSenseIds`, recurring vocabulary errors
   and the `check:`/`learn:` planning ignore evidence and attempts whose unit starts
   with `rule:`. Put the filter in one helper and use it in each place; Progress
   filters events in `Progress.tsx` before `buildProgress`. The Journal reads evidence
   only for pack senses and needs no change. Spelling:
   `recordAnswer` must not record a spelling error for an exercise whose `senseIds`
   start with `rule:` (`attempt.ts:74-85`; the server would store `rule:...` as the
   sense, `20261219000100_spelling_errors.sql:153`); test it in `learning.test.ts`.
6. Report and Today: Today labels the kinds (`today.kind.grammar_lesson`,
   `today.kind.grammar_check`); the daily report gets a grammar line (lessons and checks
   done, and correct/total over all items answered in the day's grammar tasks), and
   grammar answers never join the vocabulary tallies
   (as games, `dailyReport.ts:91`). Slot kind `grammar`.
7. Games: on a day whose grammar game is `order`, the order item may use an example
   sentence of a taught rule when it fits the order rules (6-12 words, no comma).
   Token format in the game id: no `:` or `+` inside a token (for example
   `rx.<ruleId>.<n>`); `parseGameTask`, `sensesShownBy` and Play resolve it. The game
   item built from such a token has `senseIds: ["rule:<ruleId>"]` and the item id
   `gen:game:order:rx.<ruleId>.<n>`; at most one `rx.` token per rule in a game, so the `rule:` filter covers it; game answers never count for the
   re-lesson trigger.
8. The Journal's grammar gate condition stays "met" (`Journal.tsx:68`); do not change
   the gate (DEC-36). `Journal.tsx` reads evidence only for pack senses and needs no
   change; `Journal.test.tsx` gets the isolation test.
9. New Hebrew strings only in `today.json`, `play.json` and `report.json` with keys
   starting `today.`, `play.` and `report.` as those files use.

## Acceptance criteria

1. Planner tests: one lesson per day in rule order; a re-lesson after two wrong answers
   and not on the next two learning days but again from the third; checks only when due and with an unseen
   family, at most two; the guarantee trims only new vocabulary; order of kinds;
   nothing planned without grammar data.
2. Play tests: the lesson shows the rule card then three items with the phases above;
   a check shows one unseen-family item; answers carry `rule:` sense ids.
3. Isolation tests: `rule:` evidence does not change Progress, Dictionary, the Journal
   word counts, `studiedSenseIds` or vocabulary checks.
4. DB test (`src/db/grammarTasks.test.ts`): both kinds are accepted, an unknown kind is
   still rejected.
5. Report test: the grammar line, and vocabulary tallies unchanged by grammar answers.
6. A wrong typed grammar answer records no spelling error; `combinePacks` keeps the
   grammar fields of every open country; grammar tasks render without hints.
7. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged; `npm run lint`,
   `npm run typecheck`, `npm test`, `npm run check:hebrew`, `npm run build`,
   `npm run check:dist` pass.

## Review findings to fix

1. Migration order. `20261222000100_skill_practice.sql` (S15, already applied to the live
   database) rebuilds `plan_tasks_kind_check` without the grammar kinds, so a grammar
   migration dated `20261221…` is undone by it. The grammar migration is now
   `supabase/migrations/20261223000100_grammar_tasks.sql`. Move the file you wrote to that
   name (delete `20261221000100_grammar_tasks.sql`; it must not remain). Its kind list must
   keep every current kind, including `skill_practice`, and add `grammar_lesson` and
   `grammar_check`. Never edit `20261222000100_skill_practice.sql`.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits. The operator applies the migration.
