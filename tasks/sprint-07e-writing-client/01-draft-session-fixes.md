---
id: S07E-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/drafts/draftSession.ts
  - src/drafts/draftSession.test.ts
  - src/drafts/localDrafts.ts
  - src/drafts/localDrafts.test.ts
context:
  - architecture
  - decisions
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
---

# Goal

The draft session keeps every edit, never shows or uploads another tab's text as its own,
and never keeps the key or plaintext past server expiry, so the Writing screen can be
shown again (it is hidden behind `VITE_SHOW_WRITING` until this passes review).

## Background

The cross-provider Codex review (2026-12-13) of `src/drafts/draftSession.ts` returned
FAIL. The original brief `tasks/sprint-06-drafts/05-draft-session.md`, DEC-18 and its
addendum (720 hours; purge tombstone) still apply.

## Decisions (do not reopen)

1. Findings to fix:
   - [blocker] draftSession.ts:121 — expiry waits behind pending uploads, and resuming the
     tab skips validity checks, so the key and plaintext can remain available past server
     expiry. Expiry must win over any pending upload; on `visibilitychange` to visible and
     on `focus`, re-check validity against server time before showing text.
   - [blocker] draftSession.ts:376 — a stalled upload blocks newer edits from reaching
     IndexedDB, so closing or refreshing the tab loses them. Local persistence must never
     wait on the network: every accepted edit is written locally first, independently of
     uploads.
   - [blocker] draftSession.ts:231 — the acknowledgement checks and replaces the local
     record in separate transactions, so it can erase a newer edit from another tab. Do the
     compare and replace in one IndexedDB transaction (add a compare-and-set helper to
     `localDrafts.ts`).
   - [blocker] draftSession.ts:234 — a session can upload another tab's text from shared
     IndexedDB, then show its own different text as cloud-saved and enable Done. A session
     uploads only text it wrote (tag local records with a session or writer id and a
     content hash) and marks "cloud-saved" only when the acknowledged ciphertext matches
     its own current text.
   - [major] draftSession.ts:258 — startup decryption already in flight can restore
     plaintext after close. Every async step checks the session generation after each
     await and drops its result if the session closed.
2. Each finding gets a test in `draftSession.test.ts` (or `localDrafts.test.ts`) that fails
   before the fix: two sessions sharing one fake IndexedDB, a stalled upload promise, a
   clock past expiry while an upload is pending, and close during startup decryption.

## Acceptance criteria

1. Every finding in Decision 1 is fixed and covered by a test.
2. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not commit; the harness owns commits.
