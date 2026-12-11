---
id: S05-T1
stage: 1
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/App.tsx
  - src/App.test.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/smoke.test.tsx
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

The learner answers the fatigue question once per app session, not every time they come
back to Today from a task.

## Background

Spec §3: a returning learner signs in, answers a short fatigue question, gets a short
explanation and the next task. Today (`src/screens/Today.tsx`) keeps the answer in its
own `useState`, so it is lost whenever the route changes to Play and back. The S04-T5
smoke test (`src/smoke.test.tsx`) records this as an `it.todo` under
"smoke: known issues" and answers the question twice in Flow A.

## Decisions (do not reopen)

1. `App` owns the fatigue answer for the session: `const [fatigue, setFatigue] =
   useState<string | null>(null)`, passed to Today as props `fatigue` and
   `onFatigue(id: string)`. Today keeps no fatigue state of its own and asks only when
   `fatigue` is `null`.
2. Signing out resets the answer to `null`, so the next sign-in asks again. A page
   reload also asks again (nothing is stored).
3. In `src/smoke.test.tsx`, remove the `it.todo` and the second fatigue answer in Flow A,
   and assert instead that after returning from Play the fatigue question is not shown
   and the plan is.
4. Either keep the state in `App` and pass it through `SignedIn` with an explicit reset
   on sign-out, or keep it in `SignedIn` (reset on unmount); both are fine. Arriving
   signed in after sign-up also asks. No reset at midnight. The sign-out test may sign
   back in through the SignIn form with the fake port.

## Acceptance criteria

1. `src/screens/today.test.tsx`: with `fatigue` null the question shows and choosing an
   option calls `onFatigue` with its id; with `fatigue` set the plan loads at once.
2. `src/App.test.tsx`: answer fatigue, go to a play route and back to Today: the
   question is not shown again.
3. Signing out and in again (fake auth port) shows the question again.
4. `src/smoke.test.tsx` has no `it.todo` and Flow A answers fatigue once.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No new dependencies, no Hebrew in `.tsx` files.
- Do not commit; the harness owns commits.
