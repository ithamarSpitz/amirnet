---
id: S15-T4
stage: 3
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S15-T2
  - S15-T3
allowed_paths:
  - supabase/migrations/20261222000100_skill_practice.sql
  - src/db/dailyPlans.test.ts
  - src/db/security.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/learning/taskExercises.ts
  - src/learning/taskExercises.test.ts
  - src/learning/practiceSet.ts
  - src/learning/practiceSet.test.ts
  - src/learning/generatedItems.ts
  - src/learning/generatedItems.test.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
  - src/screens/Today.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/today.test.tsx
  - src/App.tsx
  - src/locales/he/today.json
  - docs/GO-LIVE.md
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
  - npm run check:migrations
---

# Goal

The next practice follows each word's separate meaning and spelling status (DEC-37
item 04): writing practice for spelling, meaning practice for meaning, an independent
writing check where spelling is not checked yet.

## Background

S15-T2 added `src/learning/wordSkills.ts` (`skillStatus`, `focusNext`). S15-T3 plays the
plan's practice items in sets. Plans are built by `buildDailyPlan`
(`src/core/planner.ts`) from `buildNextTasks` (`src/learning/planToday.ts`); plan task
kinds are checked in SQL (`plan_tasks_kind_check`, last set in
`supabase/migrations/20261220000100_game_tasks.sql`).

## Decisions (do not reopen)

1. New task kind `skill_practice`, id `focus:<senseId>+<senseId>...`, added in a new
   migration `supabase/migrations/20261222000100_skill_practice.sql` (only the kind
   check changes, like the game migration; `docs/GO-LIVE.md` lists it).
2. At most one per learning day: 3-6 studied words that are not learned or assessed in
   this plan, ordered by need (needs/needs, then needs in one skill, then a spelling
   not yet checked). Items per word by focus: writing → a typed practice item; meaning →
   a meaning choice; spelling not checked → an independent typed item with the gloss
   only (no first letter, no hint). Phase `practice`; it is not mastery evidence.
3. Placement and budget like the spelling tasks: after obligations, only when nothing is
   carried and it fits the budget; before the assessment; never carried (own-day kind).
4. Writing items of a word whose 2-correct streak (S15-T1 rule 03) is reached today
   are dropped in play; the word's writing waits for another day.
5. Words with both statuses `knows` get no focus items (periodic reviews stay as now).
6. Play (`src/screens/Play.tsx`, both the single-task and the practice-set paths) passes
   each word's current statuses to `exercisesForTask` for `focus:` tasks, so the played
   items follow the statuses at play time (a word that became `knows`/`knows` during the
   day gets no focus item). A Play or set-screen test plays a focus task with real
   statuses and checks the item kinds.

## Acceptance criteria

1. Planner tests: the focus task's words and item kinds follow the statuses; none when
   all words know both; skipped when work is carried or the budget is full; before the
   assessment; never carried.
2. DB test: the new kind is accepted; other kinds unchanged.
3. A word with spelling needs practice whose streak reached 2 today gets no further
   writing item today.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run check:migrations` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
