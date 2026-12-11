---
id: S06-T5
stage: 3
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S06-T2
  - S06-T3
  - S06-T4
allowed_paths:
  - src/drafts/draftSession.ts
  - src/drafts/draftSession.test.ts
context:
  - architecture
  - decisions
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

One draft session object keeps a piece of writing safe:
- it saves on the device at once;
- it saves to the cloud shortly after;
- it reconciles after reconnecting without ever overwriting another version;
- it shuts the draft at expiry.

## Background

Spec §10 "Drafts, expiry and local save" and DEC-18. The rules:
- save locally on every change;
- the key stays in memory only, during an online session;
- do not show a local draft at offline startup (DRAFT-REOPEN: reopen after the network
  returns);
- never extend expiry, and server time wins;
- on reconnect, never overwrite another version: on conflict, show both versions and let
  the learner choose, never merge silently;
- after expiry, clear the key and the local copy.

The building blocks:
- S06-T2: `DraftStore` in `src/drafts/draftStore.ts` (`StoreError` codes `expired`,
  `version_conflict`, `offline`);
- S06-T3: `importDraftKey`, `encryptDraft` and `decryptDraft` in
  `src/drafts/crypto.ts`;
- S06-T4: `LocalDrafts` and `LocalDraft` (`version`, `baseVersion`, `sync`) in
  `src/drafts/localDrafts.ts`.

## Decisions (do not reopen)

0. New files: `src/drafts/draftSession.ts` and `src/drafts/draftSession.test.ts`.
1. `createDraftSession({ store, local, taskSlotId, debounceMs = 2000, schedule?,
   onChange })` returns `{ start(), update(text), choose("device" | "cloud"),
   close(), state }`. `schedule` is an injectable timer for tests, and `onChange`
   receives every new state. The state has these fields:
   - `status`: `"loading" | "ready" | "saving_device" | "saved_device" |
     "saved_cloud" | "offline_locked" | "conflict" | "expired" | "error"`;
   - `text`, `expiresAt`;
   - `conflict`: `{ device: string; cloud: string } | null`;
   - `deviceOnly: boolean`.
2. Versions:
   - `baseVersion` is the last version the server confirmed (0 for none).
   - Every `update` encrypts the full text as version `baseVersion + 1` with a fresh
     IV. It writes `LocalDraft { sync: "local" }` (status `saving_device`, then
     `saved_device`) before anything else, and schedules a cloud save.
   - The cloud save sends that version. On success the session sets `baseVersion` to
     it, marks the local record `sync: "cloud"` and sets status `saved_cloud`.
   - On `offline` it keeps `saved_device` and `deviceOnly: true`, and retries on the
     next `update` or `start`.
3. `start()`:
   - It needs the network. `startDraft` gives the key, which stays only in a closure
     variable.
   - If `startDraft` or `serverNow` fails with `offline`, the status is
     `offline_locked` and nothing is decrypted.
   - If a local record exists, the session reconciles with `getLatest`:
     - local `sync: "local"` with server latest `=== local.baseVersion` → push the local
       version;
     - server latest `> local.baseVersion` and local unsynced → `conflict` with both
       texts decrypted;
     - otherwise → take the newer of the two.
   - `choose` saves the chosen text as server latest + 1 and clears the conflict.
4. Expiry: if `serverNow() >= expiresAt` at `start`, or any call raises `expired`,
   the session sets status `expired`, drops the key and text from memory, and deletes
   the local record. `close()` also drops the key and text.
5. Brief-check answers:
   - `schedule(fn, ms)` returns a cancel function.
   - A `version_conflict` on a debounced save fetches the latest version and enters
     `conflict`.
   - A server version below `local.baseVersion` is also a conflict.
   - AC2 should hold both for a second `start()` and for a fresh session over the same
     `LocalDrafts`.
   - `update` is ignored before `start` completes and in `offline_locked`, `expired`
     and `conflict` (the learner chooses first).
   - `expiresAt` is a `Date`, or `null` before `start` and after expiry.
   - `start` also calls `local.deleteExpired(serverNow)`.
   - A decryption failure sets `error` and keeps the local record.

## Acceptance criteria

1. With the memory draft store, `fake-indexeddb` and a manual `schedule`: `update`
   writes the device copy before any cloud call; flushing the timer saves to the cloud,
   and the status goes `saving_device` → `saved_device` → `saved_cloud`.
2. A cloud save that fails `offline` leaves `saved_device` with `deviceOnly`. The
   next `start` with the network back pushes it, and the server has that text.
3. `start` while offline gives `offline_locked` with empty `text` even when a local
   record exists.
4. Conflict: version 2 saved from another session while this device holds unsynced text
   gives `conflict` with both texts. `choose("device")` saves version 3 with the
   device text, and no text is lost before the choice.
5. With the memory store's `now` moved to `expiresAt`, `start` gives `expired`, the
   local record is gone, and `state.text` is empty.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
