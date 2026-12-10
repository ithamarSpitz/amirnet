---
id: S03-T12
stage: 4
model_class: hard_worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S03-T3
  - S03-T8
  - S03-T9
  - S03-T10
  - S03-T11
  - S03-T13
allowed_paths:
  - src/App.tsx
  - src/App.test.tsx
  - src/main.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/locales/he/play.json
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
  - npm run build
  - npm run check:hebrew
---

# Goal

The app ties the sprint 3 screens together: after sign-in (or in local demo mode) the
learner sets up, sees today's plan, plays a task to completion, and moves between
Journal, Dictionary, Notebook, Diagnosis and Settings by hash routes.

## Background

`docs/spec/06-game-world.md`: a task is not complete before server confirmation; story
progress and knowledge evidence are separate. `docs/spec/03-learner-journey-and-planning.md`
§3.1–§3.2: setup before anything else; then the daily plan. `docs/spec/05-algorithms.md`
§5.2: a country opens only by its gate, never by time. Read-only modules from this
sprint: `parseHash`/`routeToHash` (`src/app/router.ts`), `src/styles/app.css`,
`LearningStore` and `StoreError` (`src/data/learningStore.ts`), `createMemoryStore`,
`createSupabaseStore` (`src/data/supabaseStore.ts`), `loadSamplePack`
(`src/content/samplePack.ts`), `exercisesForTask`, `recordAnswer`, `finishTask`
(`src/learning/`), `GameShell`, `Setup`, `Today`, `Dictionary`, `Notebook`, `Journal`,
`Diagnosis` (`src/screens/`), `evaluateGate`, `evaluateSense`, `localDay` (`src/core/`).
From sprint 2: `SignIn`, `getSupabase`, `signOut`; `src/screens/SignIn.test.tsx` renders
`App` with `auth` and must keep passing unchanged.

## Decisions (do not reopen)

1. `App` props: `{ auth?: AuthProps; store?: LearningStore }`. Without `store`, `App`
   uses a memory store on the device clock with the sample pack and shows a visible
   "demo: nothing is saved" notice; the device clock is acceptable only in this demo
   mode. The sign-in behavior stays as today.
2. Signed in (or no `auth`): a header with the `app.title` heading, navigation links for
   every route, and sign-out when `auth` is given. If `store.getSettings()` is `null`,
   show `Setup` first; otherwise render the screen for the current hash, updating on
   `hashchange`. `#settings` shows `Setup` again for editing.
3. `src/screens/Play.tsx` exports `Play({ store, pack, taskId, onDone })`: find the task
   in today's plan (`getPlan(localDay(await store.serverNow()))`); get its exercises
   with `exercisesForTask` and the store's events; none → a "content missing" message and
   no writes. Run them one after another in `GameShell` (`askConfidence` true), each
   through `recordAnswer` with ordinal 1 and one operation id kept per exercise for
   retries. After all are confirmed, call `finishTask`, then evaluate the gate for the
   pack's country (all sense ids mandatory, conditions true, unlock log) and call
   `recordUnlock` only when eligible and not yet unlocked; show a short completion
   message with a link back to today.
4. `src/main.tsx` imports `./styles/app.css`; with a Supabase client it renders `App` with
   `auth` and `store = createSupabaseStore(client)`; without one, `App` with no props.
5. All new UI strings come from `t()` with keys in `src/locales/he/play.json` (`play.*`,
   `app.demo`).
6. The navigation links the six top-level routes (today, journal, dictionary, notebook, diagnosis, settings); play has no link. `#settings` renders `Setup` with `initial` set to the stored settings. `Play` calls `onDone` from its exit action and from the back-to-today button after completion; `App` then sets the hash to today. If `getSettings` rejects, `App` shows a generic error (offline message for `offline`) with a retry button.
7. Open sign-up (DEC-28; S03-T13 provides `SignUp`, `Privacy` and `SignUpPort`
   in its sign-up module): `AuthProps` gains an optional `signUp?: SignUpPort`; `main.tsx`
   passes `client.auth` for it. Signed out, `#signup` renders `SignUp` (when `signUp` is
   given), `#privacy` renders `Privacy`, anything else renders `SignIn` followed by links
   to `#signup` and `#privacy`. Signed in, the header has a `#privacy` link too.

## Acceptance criteria

1. `src/App.test.tsx` (jsdom): `App` with no props shows the demo notice and `Setup`;
   after saving settings it shows the Today screen.
2. Setting `location.hash` to `#dictionary`, `#notebook`, `#journal` and `#diagnosis`
   shows each screen; the navigation has a link per route.
3. `src/screens/Play.test.tsx` (memory store, sample pack): playing a `learn:` task with
   two correct answers records two attempts and marks the task done only after both are
   confirmed; a store that rejects the second submit leaves the task pending and shows a
   retry.
4. A task id with no exercises shows "content missing" and calls no write method.
5. `src/screens/SignIn.test.tsx` passes unchanged; signed out, `#signup` shows the sign-up
   form and `#privacy` the privacy notice; `npm run build` succeeds with no environment
   variables.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No unlock except through the gate. No network in tests, no new dependencies; Hebrew
  only in `src/locales/he/play.json`.
- Do not commit; the harness owns commits.
