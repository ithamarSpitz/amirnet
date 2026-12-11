---
id: S07-T9
stage: 5
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S07-T2
  - S07-T7
  - S07-T8
allowed_paths:
  - src/App.tsx
  - src/App.test.tsx
  - src/main.tsx
  - src/app/router.ts
  - src/app/router.test.ts
  - src/locales/he/nav.json
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:dist
  - npm run check:hebrew
---

# Goal

The Simulation and Readiness screens are reachable from the app's navigation, with the
real simulation vault when signed in and a memory store in demo mode.

## Background

S07-T7 `Simulation({ store, bank, onDone, finePointer? })` in
`src/screens/Simulation.tsx`, S07-T8 `Readiness({ store, bank })` in
`src/screens/Readiness.tsx`, S07-T5 `createMemorySimStore` and
`createSupabaseSimStore(client)`, S07-T1 `loadSimBank()`. `src/app/router.ts` has the
`Route` union with `parseHash` and `routeToHash`. `src/App.tsx` has a seven-link nav
and the S06-T7 pattern for an optional store prop with a memory fallback. `src/main.tsx`
wires Supabase when configured.

## Decisions (do not reopen)

1. `Route` gains `{ name: "simulation" }` (`#simulation`) and `{ name: "readiness" }`
   (`#readiness`).
2. `App` gains an optional prop `sims?: SimStore`; without it, `App` creates one memory
   sim store for its lifetime (with a real clock). `App` loads the bank once with
   `loadSimBank()` and passes it (possibly `null`).
3. The nav gets two links, `nav.simulation` and `nav.readiness`, in `nav.json` (nine
   links). `onDone` returns to Today. `src/main.tsx` passes
   `createSupabaseSimStore(client)` when the Supabase client exists.
4. Brief-check answers:
   - `App` also takes an optional `simBank?: SimBank | null` for tests; `undefined` means `loadSimBank()`. Tests pass `simBank={null}` for the unavailable case.
   - S07-T7 and S07-T8 are merged before this task; read their locale keys from their `simulation` and `readiness` locale files.
   - Without `sims`, App uses its memory sim store whether or not `store` is injected.
   - The settings gate applies to the new routes too.
   - `loadSimBank()` uses its own default for pending content.

## Acceptance criteria

1. `router.test.ts`: both hashes parse and round-trip.
2. `App.test.tsx`: in demo mode the nav has nine links; following `nav.simulation`
   shows the Simulation screen (its unavailable message when no bank passes the gate);
   following `nav.readiness` shows the Readiness screen.
3. `npm run build` and `npm run check:dist` pass.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
