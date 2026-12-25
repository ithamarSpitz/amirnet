---
id: S23-T2
stage: 2
model_class: hard_worker
timeout_minutes: 200
review: true
allow_protected: false
depends_on: [S23-T1]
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

The learner-facing "fix page", on the store API from S23-T1 (`src/data/learningStore.ts`,
`submitFixReport` … `fixImageUrl`).

## Screens

- A new nav item and route, e.g. `#fixes`. Add it to `NAV` in `src/App.tsx` and to the
  router in `src/app/router.ts`. Put it in a sensible nav section; the bottom bar on a
  phone may keep it under "more".
- **List**:
  - The learner's reports, newest first. Each shows its kind, a short preview, a status
    chip and an unread dot.
  - A button opens the new-report form.
  - With no reports, a short explanation of what the page is for.
- **New report form**:
  - Kind (bug, or edit suggestion), and text, required, with the 4000-character limit
    shown.
  - An optional screenshot: file input, `accept="image/png,image/jpeg,image/webp"`,
    5 MB limit, with a preview and a remove button.
  - Send, with saving and error states.
  - After sending, open the new thread.
- **Thread**:
  - The report, its screenshot and the messages in order. Learner messages and team
    messages look different. Team images (mockups) appear in the message, with a tap to
    open them full size.
  - A status line that shows the current step of new → explained/proposed → approved →
    in progress → done.
  - When the status is `proposed`, the latest proposal shows **Approve** and **Comment**
    buttons. Approve calls `approveFixProposal`. Comment opens a text box that calls
    `addFixComment`.
  - The thread is a chat: messages go both ways, any number of them. A composer is
    always available below the thread, with text and an optional image (same type and
    size rules as the screenshot, with a preview and a remove button). An image on any
    message, from either side, shows in that message.
  - Opening a thread calls `markFixSeen`.
- **Badge**:
  - The nav item shows a badge with `fixUnreadCount()` when it is greater than 0. That
    happens when a reply or proposal is waiting.
  - Refresh the badge on app load, on route change and after `markFixSeen`. There is no
    polling faster than once a minute, and no email or push.
  - Add badge support to `src/app/Shell.tsx` (an optional count on a `ShellItem`), on
    both the side nav and the bottom bar.
- In demo mode (memory store) the page works too, and nothing leaves the device.

## Rules

- RTL Hebrew UI. All strings go in `src/locales/he/` (a new `fixes.json`, or existing
  files), never inline. Learner text and team text may be in any language: render them
  as plain text with `dir="auto"`, never as HTML.
- Match the app's existing look: cards, buttons, chips, the illustrations style.
- Accessibility: labelled inputs, a badge with an accessible name, buttons with names.

## Tests

jsdom tests on the memory store:

- Submit with and without a screenshot.
- The list shows status and unread.
- A team reply (through the memory store's test helper) shows the badge, and opening
  the thread clears it.
- A proposal shows Approve and Comment, and Approve moves the status to `approved`.
- Comments append, with and without an image, and team messages with images show.
- No `[[` markers.
- Rejections: a file over 5 MB, and a wrong file type.
