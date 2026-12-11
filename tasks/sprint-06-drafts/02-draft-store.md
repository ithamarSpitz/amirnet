---
id: S06-T2
stage: 2
model_class: worker
timeout_minutes: 50
review: true
allow_protected: false
depends_on:
  - S06-T1
allowed_paths:
  - src/drafts/draftStore.ts
  - src/drafts/memoryDraftStore.ts
  - src/drafts/supabaseDraftStore.ts
  - src/drafts/draftStore.test.ts
  - src/data/learningStore.ts
  - src/data/supabaseStore.ts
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

The app talks to the draft vault through one `DraftStore` port, with an in-memory
implementation for demo mode and tests and a Supabase implementation over the S06-T1
functions.

## Background

S06-T1 added `start_draft`, `get_draft_key`, `save_draft_version`, `get_draft`,
`list_drafts` and `draft_now` in `supabase/migrations/20261213000100_drafts.sql`
(bytes as base64 text; errors `not_found`, `expired`, `version_conflict`,
`not_authenticated`). `src/data/learningStore.ts` defines `StoreError` and
`StoreErrorCode`. `src/data/supabaseStore.ts` maps database errors through
`mapError` and its `STORE_CODES` list, and defines the `DbClient` shape
(`rpc(fn, args)`). Follow the same patterns.

## Decisions (do not reopen)

0. New files: `src/drafts/draftStore.ts`, `src/drafts/memoryDraftStore.ts`,
   `src/drafts/supabaseDraftStore.ts` and `src/drafts/draftStore.test.ts`.
1. `StoreErrorCode` gains `"expired"` and `"version_conflict"`, and `STORE_CODES`
   lists them. Nothing else changes in those two files, except exporting `mapError`
   if the Supabase draft store reuses it.
2. `src/drafts/draftStore.ts` exports `type DraftInfo = { draftId: string; taskSlotId:
   string; createdAt: Date; expiresAt: Date }`, `type DraftVersion = { version: number;
   iv: Uint8Array; ciphertext: Uint8Array; savedAt: Date }`, and `interface
   DraftStore` with:
   - `startDraft(taskSlotId): Promise<DraftInfo & { key: Uint8Array }>`
   - `getKey(draftId): Promise<Uint8Array>`
   - `saveVersion(draftId, version, iv, ciphertext): Promise<{ savedAt: Date }>`
   - `getLatest(draftId): Promise<DraftVersion | null>`
   - `listDrafts(): Promise<(DraftInfo & { latestVersion: number | null })[]>`
   - `serverNow(): Promise<Date>` (Supabase: the existing `server_now` RPC)
3. `createMemoryDraftStore({ now?: () => Date })` follows the SQL rules exactly: one
   draft per slot, 30-day expiry, `expired` from `expiresAt`, `version_conflict`
   unless the version is latest + 1, and 32-byte random keys from
   `crypto.getRandomValues`. It throws `StoreError`.
4. `createSupabaseDraftStore(client: DbClient)` calls the RPCs, converts base64 to and
   from `Uint8Array`, and maps errors to `StoreError` (a thrown `TypeError` is
   `offline`).
5. One contract test suite runs against the memory store and against the Supabase store
   over a fake `DbClient` that wraps a memory store's behaviour, so both meet the same
   cases.
6. Brief-check answers:
   - Accept a row array or a single object from the RPCs.
   - `serverNow` uses `server_now`.
   - The memory store enforces a 12-byte IV and 16–65,536-byte ciphertext, failing with
     `invalid_input`, and uses `crypto.randomUUID()` ids.
   - No ordering is asserted for `listDrafts`, and `not_found` is tested with an
     unknown id.
   - `getLatest` may drop `expiresAt`.

## Acceptance criteria

1. Contract: `startDraft` twice returns the same id, times and key; `saveVersion` 1
   then 2 works, and a repeat raises `version_conflict`; `getLatest` returns the bytes
   saved.
2. Contract: at `expiresAt` every method raises `expired` for that draft, and
   `listDrafts` omits it.
3. Supabase store: base64 round-trips binary bytes 0–255 unchanged; PostgREST errors
   with message `expired` or `version_conflict` map to those codes; a thrown
   `TypeError` maps to `offline`.
4. Existing tests in `src/data/` still pass.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
