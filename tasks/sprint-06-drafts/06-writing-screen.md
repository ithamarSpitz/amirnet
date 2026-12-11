---
id: S06-T6
stage: 4
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S06-T5
allowed_paths:
  - src/screens/Writing.tsx
  - src/screens/writing.test.tsx
  - src/locales/he/writing.json
context:
  - architecture
  - decisions
  - docs/spec/07-screens-and-ui-states.md
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A Writing screen lets the learner write a short English journal entry. It always shows
honestly where the text is saved, and handles offline reopen, conflicts and expiry.

## Background

Spec §7: Writing has an editor, a word counter and submit, with states for draft save,
waiting and fallback. Spec §10 requires the UI to tell apart:
- typing;
- saved on this device;
- saved to the cloud;
- error;
- expired.

It must warn before writing when persistent storage is not granted, and never claim a
save that did not happen. No AI grading exists (DEC-04): this sprint has no automatic
correction. S06-T5's `createDraftSession` in `src/drafts/draftSession.ts` gives the
states, and S06-T4's `requestPersistence` is in `src/drafts/localDrafts.ts`. Strings
come from `t()`, which loads every `src/locales/he/*.json` automatically.

## Decisions (do not reopen)

0. New files: `src/screens/Writing.tsx`, `src/screens/writing.test.tsx` and
   `src/locales/he/writing.json` (`writing.*` keys).
1. `Writing({ store, local, taskSlotId, onDone })`. The props are a `DraftStore`, a
   `LocalDrafts`, the slot id and a callback. The screen shows:
   - a Hebrew instruction: write 3–5 English sentences about today's stop in the
     journal;
   - a `<textarea>` with `dir="ltr"` and `lang="en"`, labelled;
   - a live English word count;
   - one status line per session status;
   - a `done` button that is enabled once there are 3+ words and the status is
     `saved_cloud`, and calls `onDone`.
2. Before the editor is enabled, the screen calls `requestPersistence()`. If it returns
   `denied` or `unavailable`, a warning says the text may not survive on this device
   until it is saved to the cloud. The editor is still enabled.
3. Each status shows:
   - `offline_locked`: a message to connect to reopen the draft, and no editor;
   - `conflict`: both versions read-only, side by side, each with a choose button that
     calls `choose`;
   - `expired`: a message that the draft expired and a new writing task will be
     offered, with no text shown;
   - `deviceOnly`: the status says saved on this device only, never saved.
4. Brief-check answers:
   - Extra optional props: `schedule`, passed to the session, and `persistence`
     (default `requestPersistence`).
   - `local` may be `null`: the screen then shows its error status and no editor.
   - Tests check outcomes through the memory store (no mocking of
     `createDraftSession`).
   - Done needs `saved_cloud` and `!deviceOnly`, and calls `close()` before
     `onDone`.
   - `saving_device` shows as typing/saving.
   - `ready` shows no status line.

## Acceptance criteria

1. `writing.test.tsx` (jsdom, memory draft store, `fake-indexeddb`): typing shows the
   device-saved status, then the cloud-saved status after the debounce (use the
   session's injectable `schedule` or fake timers).
2. A store that fails `offline` shows the device-only status and never the cloud-saved
   one.
3. Offline start shows the reconnect message and no `textarea`; an expired draft shows
   the expired message and no text.
4. A conflict shows both texts, and choosing one calls `choose` with the right side.
5. A stubbed `requestPersistence` that returns `denied` shows the warning; the
   textarea has `dir="ltr"`; no `.tsx` file contains Hebrew.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
