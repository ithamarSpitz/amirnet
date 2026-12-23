---
id: S20-T1
stage: 1
model_class: hard_worker
timeout_minutes: 180
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/**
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

A scripted learner goes through the whole route, Switzerland → England → Italy → Japan
(`src/content/route.ts`), in one automated test on the real content packs and the real
learning logic. Every bug the script finds is fixed in the app code, with the script as
its regression test.

## Background

The learner is on Switzerland now; England, Italy and Japan have never been reached by a
real learner, and their grammar units (England en-g01..g03 from S14g, Italy it-g01..g03 from S17, Japan jp-g01..g02 from S18g) have only been checked as content.
The screens (`src/screens/Today.tsx`, `Play.tsx`, `DayAssessment.tsx`, `DailyReport.tsx`)
call the learning modules in `src/learning/` and the gate in `src/core/gate.ts` through the
store in `src/data/` (`createMemoryStore({ now })` with a controllable clock). Setup and
placement are in `src/screens/Setup.tsx` and `src/screens/Diagnosis.tsx` with
`src/learning/diagnosis.ts`; call the same store and learning functions they call. Read how
`Today.tsx` builds its plan arguments (senses, playable, shows, lemmaOf, senseOf,
itemKindOf, grammar) and reuse that wiring; do not reimplement it.

## Decisions (do not reopen)

1. New test file `src/journey.test.ts`, with exported helpers in `src/journey/learner.ts`:
   at least `startOfCountry(countryId)` that returns a store (and clock) at the first
   learning day of that country, reached by the scripted learner; S20-T2 uses it. It
   uses the real country packs (`src/content/countryPack.ts`), the memory store and a fake
   clock that the script advances; no network, no mocks of learning or gate logic.
2. The scripted learner: completes setup and placement as a learner who knows few words;
   each learning day runs `planCurrent`, does every task in order through the same
   functions the screens use (`recordAnswer`, `recordGameAnswer`, `finishTask`, practice
   sets, grammar lessons and checks, day assessment), and then moves the clock to the next
   day. It answers mostly correctly, with a fixed seed: about 1 in 6 typed answers is a
   plausible misspelling (a doubled or dropped letter), and about 1 in 8 choice answers
   is wrong.
3. Speed: aim for under 60 s; if the real gate needs more days than that allows, report
   the day count and runtime instead (never shorten a gate or interval, DEC-35 #09); the
   test may be marked with a longer vitest timeout. The script may answer a country's remaining
   reviews on their due days without running the full day UI logic, as long as every
   answer goes through `recordAnswer` and the gate is evaluated by the real
   `evaluateGate`. Run at least 3 full learning days in each country, including the first
   day after each country transition.
4. Invariants checked on every full day; each failure message names the day, the country
   and the task:
   - the plan has at least one task, and no task points at missing content (every
     exercise id, sense id and grammar rule id it names exists in the packs);
   - each practice set has exactly `PRACTICE_SET_SIZE` (10) questions with no repeated
     exercise;
   - spelling (DEC-35 #05, `src/learning/spellingPatterns.ts`): a single misspelling may
     stay a hypothesis (`possible`); when the same error pattern repeats on two learning
     days and becomes `supported`, targeted spelling practice for it appears in a plan
     within the next 3 learning days (operator rule, 2026-12-18). The script repeats one
     pattern on purpose to check this;
   - each country with shown grammar rules gets a `glesson:` task for a new rule within its
     first 3 days, and grammar checks only use shown rules of open countries;
   - the day assessment opens when the study tasks are done and has at most
     `ASSESSMENT_CAP` items;
   - the current country only moves forward along `ROUTE`, only when `evaluateGate` passes,
     and the new country's senses appear in the plan of the next learning day;
   - the run reaches Japan and finishes at least 3 days there without an exception.
5. Fix at most 6 bugs in this task; list any further failures in OPEN_ISSUES with the
   failing invariant, day and country, and leave their invariants in the test marked
   `it.fails` with a comment naming the open issue. When an invariant fails because of an app bug, fix the bug in `src/**` (not in
   `content/**`), keep the invariant, and add a focused unit test next to the fixed
   module. If an invariant contradicts a decision in `docs/decisions.md`, stop and report
   it; do not change the invariant to pass.
6. If content (not code) is the cause, for example a missing translation, do not edit
   content: report the content id and the problem in the report's OPEN_ISSUES.

## Acceptance criteria

1. `src/journey.test.ts` runs the whole route and checks every invariant in Decision 4;
   `src/journey/learner.ts` exports `startOfCountry`; the report gives the runtime and the
   learning-day count per country.
2. Every bug found is fixed, with a unit test, and listed in the report with a one-line
   cause.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only files in `allowed_paths`. No migration, no new dependency.
- Never weaken or delete an existing test.
- Hebrew only in `src/locales/he/**` and `content/**/he/**`; tests use `\u05xx` escapes.
- Do not commit; the harness owns commits.
