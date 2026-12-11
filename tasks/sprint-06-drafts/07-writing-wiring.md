---
id: S06-T7
stage: 5
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S06-T6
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

The Writing screen is reachable from the app's navigation, with real encrypted drafts
when signed in and in-memory drafts in demo mode.

## Background

S06-T6 added `Writing({ store, local, taskSlotId, onDone })` in
`src/screens/Writing.tsx`. S06-T2 added `createMemoryDraftStore` and
`createSupabaseDraftStore(client)`, and S06-T4 added `openLocalDrafts()`.
`src/app/router.ts` has the `Route` union with `parseHash` and `routeToHash`.
`src/App.tsx` takes `auth?` and `store?`, and has a six-link nav. `src/main.tsx`
wires Supabase when configured. Nav labels live in `src/locales/he/nav.json`.

## Decisions (do not reopen)

1. `Route` gains `{ name: "writing" }` with hash `#writing`; `parseHash` and
   `routeToHash` handle it.
2. `App` gains an optional prop `drafts?: DraftStore`. Without it (demo mode), `App`
   creates one memory draft store for its lifetime. `App` opens `LocalDrafts` once. If
   IndexedDB is unavailable, the Writing route shows the screen's error state, not a
   crash.
3. `taskSlotId` is `writing|<server study day>`, from `store.serverNow()` and the
   existing `localDay` helper (read-only use). `onDone` returns to Today.
4. The nav gets a seventh link, `nav.writing`, in `nav.json`. `src/main.tsx` passes
   `createSupabaseDraftStore(client)` when the Supabase client exists.
5. Brief-check answers:
   - `LocalDrafts` opens lazily on the first `#writing` visit, once per App.
   - If it fails, App passes `local={null}` and Writing shows its error state (S06-T6
     allows `null`).
   - The slot day comes from the `LearningStore`'s `serverNow`; if that rejects, show
     the existing `app.error` alert.
   - Without `drafts`, App falls back to a memory draft store.
   - `fake-indexeddb` comes from S06-T4.

## Acceptance criteria

1. `router.test.ts`: `#writing` parses to `{ name: "writing" }` and round-trips.
2. `App.test.tsx`: in demo mode the nav has seven links; following `nav.writing`
   shows the Writing screen's textarea (stub `indexedDB` with `fake-indexeddb`).
3. In demo mode, without IndexedDB, the Writing route renders an error state and the
   rest of the app still works.
4. `npm run build` and `npm run check:dist` pass.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
