---
id: S23c-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/**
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
---

# Goal

An open fix-page thread (`#fixes/<id>`, `src/screens/Fixes.tsx`) shows new team messages
without being reopened. Today the thread loads once on open, so a team reply or proposal
posted while it is open appears only after the learner leaves and comes back. The nav
badge already shows it.

## Required behaviour

- While a thread is open and the tab is visible (`document.visibilityState ===
  "visible"`), reload it with `getFixThread` every 30 s.
- When the tab becomes visible again (`visibilitychange`) or the window regains focus,
  reload it at once.
- Do not poll while the tab is hidden. Stop when the thread closes or the screen
  unmounts. Never run two reloads at the same time.
- When the reload brings a new team message, show it in place. Then call `markFixSeen`
  and refresh the badge, as opening the thread does. Keep the scroll position, and
  never clear a comment the learner is typing or the image they chose.
- A failed reload keeps the current thread on screen and tries again on the next tick.
  Show no error for a background reload.
- When a proposal arrives during polling, its Approve and Comment buttons appear.
- The list view (`#fixes`) may stay as it is.

## Tests

Use fake timers and the memory store's `teamPostFixMessage`:

- A team message posted while the thread is open appears after 30 s, and after a
  `visibilitychange` to visible, with no remount.
- There is no reload while hidden.
- A draft comment survives a reload.
- The badge clears after the in-place update.
- Timers are cleaned up on unmount.
- A failed reload keeps the thread on screen.
