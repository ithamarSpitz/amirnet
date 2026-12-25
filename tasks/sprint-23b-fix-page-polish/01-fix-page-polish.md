---
id: S23b-T1
stage: 1
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/**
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

Three follow-ups to the fix page (S23: `src/screens/Fixes.tsx`, `src/locales/he/fixes.json`,
`src/styles/fixes.css`, `src/app/Shell.tsx`), found in a browser check of the deployed
build.

## 1. The nav item returns to the list

Today the open thread is internal state of `Fixes.tsx`, and the route stays `#fixes`.
When a thread is open, clicking the "fixes" nav item (side nav, or bottom bar "more") does
nothing, so the learner stays in the thread. Required:

- Clicking the nav item for the current route `fixes` always shows the list. The same
  happens when the badge is showing.
- Simplest option: give a thread its own route, for example `#fixes/<id>`, in
  `src/app/router.ts`. Then the browser Back button also goes from a thread to the list,
  and a reload reopens the same thread. `NAV_FOR_ROUTE` keeps the nav item highlighted
  in a thread. Any other approach must give the same result.
- "Back to list" keeps working.

## 2. A Hebrew file button with the file name

Both file inputs use the native control: the screenshot in the new-report form, and the
image in the thread composer. The browser shows its own text, such as "Choose File" and
"No file chosen", in the browser's language. Required:

- A styled button in Hebrew in the app's style, from a new string in
  `src/locales/he/fixes.json`, for example "choose an image". It opens the file picker.
  Keep a real `<input type="file">`, visually hidden but focusable and labelled, so it
  works with keyboard and screen readers.
- After a choice, show the file name, with `dir="auto"` and long names truncated, next to
  the existing preview and remove button. With nothing chosen, show a short Hebrew hint.
- Keep the existing accept list, the 5 MB limit and the error messages.

## 3. A local end-to-end path for team messages

The team side (badge, proposal, Approve, team images) can be checked in a real browser
only through a team message. Demo mode uses the memory store, which already has the
test-only `teamPostFixMessage`. Required:

- Only when the build mode is `e2e` (`import.meta.env.MODE === "e2e"`, from
  `vite build --mode e2e`) and the app is in demo mode (memory store), expose
  `window.__amirnetE2E = { teamPostFixMessage }`. It calls the memory store's helper and
  then refreshes the badge the way the app does after a store change, so the badge shows
  without a reload.
- Production builds (`vite build`, mode `production`) must not contain it. Extend
  `scripts/check-dist.ts` and its test so `check:dist` fails if `__amirnetE2E` appears in
  `dist/`.

## Tests

- Navigation: open a thread, then click the nav item: the list shows. Browser back from
  a thread shows the list. A reload on `#fixes/<id>` shows the thread. In the thread, the
  nav item stays highlighted.
- File button: the Hebrew button text shows. After a file is chosen, its name shows.
  Remove clears it. The input stays labelled. No English browser text is relied on.
- The e2e hook is absent in the default test and production mode.
- `check:dist` fails when `__amirnetE2E` is in `dist/`.
- All existing tests pass.
