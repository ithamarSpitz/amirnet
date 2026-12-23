---
id: S20-T2
stage: 2
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on:
  - S20-T1
allowed_paths:
  - src/**
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

The same scripted learner, driven through the real screens (`App` rendered in jsdom with
the memory store, as `src/smoke.test.tsx` does), completes full learning days in each of
the four countries, and every screen bug found is fixed.

## Background

S20-T1 added `src/journey.test.ts` (logic level) and fixed the logic bugs it found; reuse
its exported `startOfCountry(countryId)` from `src/journey/learner.ts` to bring the store to
the start of each country; build each country's start state once and reuse it. `src/smoke.test.tsx` shows
how to render `App`, fill setup, and check for missing-translation markers (`[[`) and
unexpected `console.error` calls.

## Decisions (do not reopen)

1. New test file `src/journeyScreens.test.tsx`. For each country of `ROUTE`: bring the
   store to that country's first learning day with the T1 helpers, then render `App`
   and drive one full learning day through the screens only (clicks and typing on what
   the learner sees, `getByRole` / `getByText` with `t(...)` strings): Today → every
   task → practice set of 10 with its "question N of 10" counter → a grammar lesson and
   check where the plan has them → the day assessment → the daily report.
2. In Switzerland drive two more screen days after the first one (advance the clock between
   them), repeating one spelling error pattern on two days, and check that the targeted
   spelling practice T1 checks shows on screen; on the first day of England, Italy and
   Japan check that the country transition is shown and the theme follows the country
   (`data-country`).
3. Through the whole run: no `[[` marker on any screen, no unexpected `console.error`, every
   enabled button the script clicks changes the DOM, the route or the store, and the Notebook lists the open countries' shown grammar
   rules with English runs in order (MixedText).
4. Fix screen bugs in `src/**` with a focused test next to the fixed component; content
   problems go to OPEN_ISSUES with the content id, never edited.
5. Runtime: aim for under 120 s with the start states built once; report the runtime.

## Acceptance criteria

1. `src/journeyScreens.test.tsx` covers one full screen-driven day in each of the four
   countries, with the checks in Decisions 2-3.
2. Every bug found is fixed with a test and listed in the report.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` and
   `npm run build` pass.

## Rules

- Change only files in `allowed_paths`. No migration, no new dependency.
- Never weaken or delete an existing test.
- Hebrew only in `src/locales/he/**` and `content/**/he/**`; tests use `\u05xx` escapes.
- Do not commit; the harness owns commits.
