---
id: S21-T2
stage: 1
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/journey/**
  - src/journey.test.ts
  - src/journeyScreens.test.tsx
  - package.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`src/journey.test.ts` runs in under 60 s inside the default `npm test` and keeps its
invariants. The full route run (about 115 learning days, several minutes) stays
available as an opt-in.

## Background

S20-T1 added the scripted learner (`src/journey/learner.ts`) and `src/journey.test.ts`.
The test plays every learning day from Switzerland to Japan plus 3 days, with the real
packs, the real gate and a fake clock. That is about 115 days, 130-500 s depending on
load, under a 1 h timeout. `startOfCountry(countryId)` already builds the learner at
the start of a country. `src/journeyScreens.test.tsx` (S20-T2, about 100 s) drives the
screens for one day per country and is out of scope, except where it imports from
`learner.ts`: it must keep passing unchanged in behaviour.

## Required behaviour

- Default mode, in `npm test`: under 60 s on this machine when it is idle. Report the time.
  Sample instead of running every day:
  - The first 3 learning days of each country, from `startOfCountry` or a cheaper
    equivalent you add. Use no shortcut that changes app behaviour.
  - A few later days in Switzerland, including days just before and after a gate check.
  - At least one country transition through the real gate.
- Every invariant the current test checks is still checked on the sampled days:
  - plan content;
  - practice set size and no repeats;
  - spelling support within 3 days;
  - grammar lesson in the first 3 days;
  - grammar checks only on shown rules;
  - assessment cap;
  - the gate.
  The transition invariant uses a real gate pass.
- Opt-in full mode: an environment variable, for example `JOURNEY_FULL=1`, runs the
  whole route as today, with the long timeout. Add an npm script such as
  `test:journey-full` for it. Default `npm test` does not run the full mode.
- If reaching a later country needs passing through earlier ones, cache nothing on disk.
  A faster path must still use the real learning logic. Do not shorten gates,
  intervals or service dates (DEC-35 #09), and do not change app code outside
  `src/journey/**`.

## Tests

`npm test` passes. `JOURNEY_FULL=1 npx vitest run src/journey.test.ts` passes. Report
both times.
