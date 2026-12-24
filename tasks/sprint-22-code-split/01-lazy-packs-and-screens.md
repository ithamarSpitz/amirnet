---
id: S22-T1
stage: 1
model_class: hard_worker
timeout_minutes: 240
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/**
  - vite.config.ts
  - scripts/check-dist.ts
  - scripts/check-dist.test.ts
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
  - npm run check:dist
---

# Goal

The production build is one 2.5 MB JavaScript file (`dist/assets/index-*.js`), and Vite
warns about chunks over 500 kB. The learner uses a phone. Split the bundle so the
first screen downloads only what it needs, with **no behaviour change**.

## Where the size comes from

- `src/content/countryPack.ts` loads every country's batches, Hebrew files, story and
  grammar with `import.meta.glob(..., { eager: true })`: about 2.1 MB of JSON for 4
  countries. It also imports the NGSL/NAWL stats CSVs with `?raw` (92 kB).
- `src/sim/bank.ts` eagerly loads `content/simulations/*.json` and their Hebrew files.
- Every screen in `src/screens/` and the games in `src/games/` are imported statically
  by `src/App.tsx`.

## Required behaviour

- Country content loads per country, as separate chunks. Load the packs the app needs
  for the learner's state before any screen uses them: at least the current country,
  plus every country whose content a screen shows (open countries for grammar checks,
  the Notebook, the Dictionary, the Journal and the progress views). Read how
  `App.tsx` builds `loadedPacks` and how each screen uses it. Every screen must show
  exactly what it shows today, once its packs are loaded.
- While packs load, show a short loading state that fits the app's style. Use an
  existing Hebrew string if there is one; otherwise add one under `src/locales/he/`.
  If loading fails, show an error with a retry, as other screens do.
- Screens that are not on the first path are lazy-loaded with `React.lazy` and
  `Suspense`: the game screens, Simulation, Writing, Progress, Readiness, the Dictionary
  and Notebook views, Settings and similar. Today, Setup and the sign-in flow may stay
  in the entry chunk.
- The simulation bank and the NGSL/NAWL sources load only where they are used.
- Tests and scripts that use the packs synchronously (`src/journey/**`, content
  validators and `scripts/*`) keep working. Keep a synchronous loader for node and
  tests if needed. Do not weaken any test.
- No new dependencies. Do not change content, learning logic, gates or the store.
  Keep `base: "/amirnet/"`.

## Acceptance

- `npm run build` gives no chunk-size warning, or explain any chunk that stays over
  500 kB and why.
- Report a table of the chunks before and after: name, size and gzip size. Mark which
  ones the first Today screen of a Switzerland learner loads, and the total gzip size
  of that first load before and after.
- Extend `scripts/check-dist.ts` (and its test) so the build fails if the entry chunk
  grows over a limit you set from the new size plus about 20 %.
- Tests show that each country's pack loads on demand and that a screen waits for its
  packs: no flash of empty content and no `[[` markers.
- All existing tests pass, including `src/journeyScreens.test.tsx` (it drives App in
  jsdom, so it must wait for lazy screens and packs).
