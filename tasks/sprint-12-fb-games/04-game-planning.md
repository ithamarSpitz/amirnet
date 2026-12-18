---
id: S12-T4
stage: 3
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S12-T2
  - S12-T3
allowed_paths:
  - src/games/gameTasks.ts
  - src/games/gameTasks.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/learning/taskExercises.ts
  - src/learning/taskExercises.test.ts
  - src/learning/dailyReport.ts
  - src/learning/dailyReport.test.ts
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/report.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every learning day includes real games for vocabulary and grammar, with mechanics that
vary from day to day, played inside the journey and reported with the day
(DEC-35 item 01).

## Background

S12-T1: `src/games/gameItems.ts` (`genMemory`, `genSort`, `genOrder`, `genTiles`,
`gradeGame`) and `recordGameAnswer`. S12-T2: task kind `game`. S12-T3: `GamePlayer`
and `gameSave.ts` (with a clear function for sign-out). Plans are built in
`buildNextTasks` (`src/learning/planToday.ts`) through `buildDailyPlan`
(`src/core/planner.ts`); S11-T4 added spelling tasks there as a step after (d) with a
"due" guarantee that trims new material, and an optional lemma lookup passed from Today
and `src/App.tsx`. A task's content comes only from its id. `sensesShownBy`
(`src/learning/taskExercises.ts`) drives the same-day recall exposure rule. The daily
report (`src/learning/dailyReport.ts`, `parseSlot`) has slot kinds including `spelling`,
excluded from study tallies. Sign-out clears local sessions (S09-T1).

## Decisions (do not reopen)

1. Game task ids: `game:<mechanic>:<senseId>+<senseId>+...` (kind `game`, 3 minutes).
   Items per task: memory 1 item (4-6 pairs), sort 1 item (6-8 words), order 2-3 items
   (one per sense), tiles 3 items (one per sense). `gameItemsForTask(taskId, senses,
   seed)` in `src/games/gameTasks.ts` rebuilds them; seeds from `attemptSeed` with the
   plan's local day.
2. Every learning day gets one vocabulary game (memory or tiles) and one grammar game
   (sort or order) when the data allows, whether or not it has a study task. Mechanics
   alternate by learning day `seq` (odd: memory + order; even: tiles + sort), falling back
   to the other mechanic of the same skill when the data does not allow the item, and
   skipping that skill's game when neither works. Game-only days create no assessment.
3. Guarantee: at least one game per learning day. The guaranteed game alternates by `seq`
   between the grammar and the vocabulary game; it is added even when the budget is
   tight, trimming new material exactly as the due spelling practice does (never other
   tasks), and added anyway if it still does not fit. The second game is added only
   within the remaining budget and when nothing is carried over.
4. The planner chooses game words itself, after it knows which learn tasks survive:
   `DailyPlanInput` gets `seq` and an optional `gameFor(skill, learnSenseIds, seq)`
   callback returning a game `PlanTask` or null; `buildDailyPlan` calls it after step
   (d) and again after any trim, and a game may use a sense learned today only if that
   `learn:` task is in the final plan (otherwise it is rebuilt from the remaining senses
   or the other mechanic). Word pool: senses studied before this plan (most recently
   studied first), then today's surviving learned senses if too few; never the senses of
   the day's spelling practice or transfer tasks (`parseSpellingTask(id).senseIds`). A
   game that uses any of today's learned senses goes after all of today's same-day
   recalls; otherwise right after the learn and check tasks. Games come before spelling
   and the assessment, are own-day (never carried), and count as tasks for "all tasks
   done". `sensesShownBy` reports the senses of every game task.
5. Sense data: keep the S11 `lemmaOf` argument unchanged. Add a new optional trailing
   `senseOf?: (id) => ClozeSense | undefined` to `buildNextTasks`, `startAfter`,
   `planCurrent` and `startNextLearningDay`, built by a new exported `contentSenses()` in
   `Today.tsx` (like `contentLemmas()`, over every route pack) and passed from Today and
   `src/App.tsx`; without it no games are planned.
6. Play renders `GamePlayer` for `game:` tasks with `pack.countryId`, `saveKey`
   `<planId>:<taskId>`, items rebuilt by `gameItemsForTask` from the same
   `contentSenses()` lookup (not only the current and sample packs), and `onResult`
   calling `recordGameAnswer` with `taskId` `` `${planId}:${taskId}` `` (as for other
   tasks), attempt ordinal 1, a new operation id per item reused on retry, and the same
   `already_answered` handling as other answers. For every order item shown, Play calls
   `recordShown(planId, [sentence])` so later clozes avoid it. It finishes the task after
   the last result is confirmed. Items already answered (a plan attempt exists for the
   item id) are skipped on return.
7. Daily report: `parseSlot` gives `game:` tasks slot kind `game`; game slots never count
   in study, recall or assessment tallies or recurring-error lists; the report shows a
   "games" line with the games played that day and how many first checks were right.
   Sign-out (`src/App.tsx`, next to `clearAssessmentSessions()`) also calls the game save
   clear function.

## Acceptance criteria

1. Planner/learning tests: a learning day (with or without study tasks) gets a
   vocabulary and a grammar game with the `seq` alternation and fallbacks; a game never
   uses a sense whose learn task was trimmed, nor a spelling task's sense; the guaranteed game is present with a full budget
   (trimming new material only); the second game respects the budget; placement after
   recalls when today's words are used; games are not carried; plans from Today and from
   the daily report's button both get games.
2. `gameItemsForTask` tests per mechanic and for unknown ids.
3. Play tests: a game task plays through `GamePlayer`, records each item once under the
   plan-scoped task id, finishes the task after confirmation, skips answered items on
   return, works with a sense from a non-current pack, and an order item's sentence is
   then avoided by the day assessment's cloze.
4. Report tests: game slots excluded from tallies and shown in the games line.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
