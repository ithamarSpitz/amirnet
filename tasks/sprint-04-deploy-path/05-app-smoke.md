---
id: S04-T5
stage: 1
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/smoke.test.tsx
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

One end-to-end jsdom test walks the whole app the way a new user will on go-live day,
so a broken wiring between screens is caught before deploy.

## Background

Sprint 3 built `src/App.tsx` (props `auth?` and `store?`; demo mode with the memory
store when neither is given), sign-in and sign-up (`src/screens/SignIn.tsx`,
`src/screens/SignUp.tsx`, `src/auth/signUp.ts`), Setup, Today, Play, Dictionary,
Notebook, Journal and Diagnosis, the hash router in `src/app/router.ts`, the memory
store in `src/data/`, and the Switzerland sample pack. Each screen has its own tests;
nothing yet checks the screens together. Read `src/App.tsx` and the screens to find
labels and roles; Hebrew text comes from `src/locales/he/**` through `t()`, so query by
role, label key or `data-testid` that already exists, not by copying Hebrew into the
test.

## Decisions (do not reopen)

0. New file: `src/smoke.test.tsx` (jsdom, `// @vitest-environment jsdom`), using the
   real `App`, the real memory store and Testing Library. No network, no Supabase.
1. Flow A, demo mode: render `<App />`; complete Setup; answer the fatigue question;
   see a non-empty plan on Today; open the first task; answer every exercise in it;
   return to Today and see that task marked done; visit `#dictionary`, `#notebook`,
   `#journal` and `#diagnosis` and see each screen render without an error state.
2. Flow B, signed out with a fake auth port and a fake sign-up port (objects with the
   same shape as the ports in `src/auth/`): the sign-in screen shows; following the
   sign-up link and signing up with a fake that returns a session leads to Setup.
3. Neither flow may log a React error or a failed `t()` key: spy on `console.error` and
   fail if it was called.
4. Clarifications: also fail if any rendered text contains `[[` (a missing `t()` key);
   the `console.error` spy may ignore only messages containing `not wrapped in act`;
   leave the clock unpinned (no fake timers) and select every weekday in Setup so any run
   day is a study day; query by role, label and `t()` text (there are no `data-testid`s).
   If Today asks the fatigue question again after Play, answer it again and add an
   `it.todo` for it.
5. If the flow exposes a real bug in a screen, do not change the screen: leave the
   failing assertion out, add an `it.todo` naming the bug, and report it under
   `OPEN_ISSUES`.

## Acceptance criteria

1. Flow A passes and covers Setup → Today → Play → Today (task done) → the four other
   screens.
2. Flow B passes and ends on Setup after sign-up.
3. `console.error` is never called in either flow.
4. The test file has no Hebrew characters.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. Bugs found in other files are reported, not
  fixed.
- If an existing test outside `allowed_paths` fails, stop and report it. Never weaken a
  test to hide a regression.
- No network, no new dependencies, no secrets.
- Do not commit; the harness owns commits.
