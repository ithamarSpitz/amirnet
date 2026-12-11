---
id: S06-T4
stage: 1
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/drafts/localDrafts.ts
  - src/drafts/localDrafts.test.ts
  - package.json
  - package-lock.json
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

The browser keeps the latest encrypted version of each draft in IndexedDB, so writing
survives closing the tab or losing the network. It stores no key and no plaintext.

## Background

Spec §10 (Q09): a draft must survive closing the site even with no network; IndexedDB
stores ciphertext only, with opaque id, version, expiry and sync state; save immediately
on change; do not rely on `unload`; requesting persistent storage is not a guarantee,
and the UI must warn when it is not granted. DEC-18. jsdom has no IndexedDB, so tests
need an in-memory implementation.

## Decisions (do not reopen)

0. New files: `src/drafts/localDrafts.ts` and `src/drafts/localDrafts.test.ts`.
1. Add the dev dependency `fake-indexeddb` at an exact version (no caret) with
   `npm install --save-dev --save-exact fake-indexeddb`, and commit the lockfile
   change. No other dependency changes.
2. `type LocalDraft = { draftId: string; version: number; baseVersion: number; iv:
   Uint8Array; ciphertext: Uint8Array; expiresAt: string; savedAt: string; sync: "local"
   | "cloud" }`. `expiresAt` and `savedAt` are ISO strings. The type has no key or
   text field.
3. `openLocalDrafts(factory: IDBFactory = indexedDB): Promise<LocalDrafts>` opens
   database `amirnet-drafts` v1 with store `drafts` (key path `draftId`). Methods:
   - `put(d)`, which resolves only after the transaction's `complete` event and keeps
     one record per draft;
   - `get(draftId)`, `list()` and `delete(draftId)`;
   - `deleteExpired(serverNow: Date): Promise<number>`, which removes records with
     `expiresAt <= serverNow`.

   Errors reject with `LocalDraftError` (exported, with code `"unavailable" |
   "quota" | "write_failed"`). A `QuotaExceededError` maps to `"quota"`.
4. `requestPersistence(): Promise<"granted" | "denied" | "unavailable">` uses
   `navigator.storage.persisted()` and then `persist()`, and returns `"unavailable"`
   when the API is missing.
5. Brief-check answers: the default factory is `globalThis.indexedDB`, and a missing
   API rejects with `unavailable`. Read failures (`get`, `list`, `delete`) map to
   `unavailable`. `put` stores records as given, without validation. Add one quota test
   with a stubbed store whose `put` throws `QuotaExceededError`.

## Acceptance criteria

1. With `fake-indexeddb`: `put`, then `get`, returns equal bytes; a second `put` for
   the same draft replaces the first; `list` returns all; `delete` removes one.
2. `deleteExpired` removes exactly the records at or past `serverNow` and returns
   their count.
3. A stored record, read back raw from the object store, has no `key` or `text`
   property, and its fields are exactly those of `LocalDraft`.
4. `requestPersistence` returns `"unavailable"` with no `navigator.storage`, and
   `"granted"` or `"denied"` from a stubbed `persist()`.
5. `package.json` gains only `fake-indexeddb` under `devDependencies`, at an exact
   version.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
