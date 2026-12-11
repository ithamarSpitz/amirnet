---
id: S06-T3
stage: 1
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/drafts/crypto.ts
  - src/drafts/crypto.test.ts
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

Draft text is encrypted and decrypted with AES-GCM through Web Crypto, bound to its draft
id and version, with a fresh IV every time and a key that can never be exported.

## Background

Spec §10 and DEC-18: IndexedDB and the server hold ciphertext only; each encryption has
a unique IV; the AAD binds draft id and version; the key exists only in memory during an
online session and is never stored. Web Crypto (`globalThis.crypto.subtle`) is
available in browsers over HTTPS and in Node 22, where Vitest runs.

## Decisions (do not reopen)

0. New files: `src/drafts/crypto.ts` and `src/drafts/crypto.test.ts`.
1. `importDraftKey(raw: Uint8Array): Promise<CryptoKey>` imports exactly 32 bytes as
   AES-GCM with `extractable: false` and usages `encrypt` and `decrypt`. Any other
   length throws.
2. `encryptDraft(key, draftId, version, text): Promise<{ iv: Uint8Array; ciphertext:
   Uint8Array }>` uses a new 12-byte IV from `crypto.getRandomValues`, the UTF-8
   text, and AAD = UTF-8 of `${draftId}:${version}`, with the default 128-bit tag.
3. `decryptDraft(key, draftId, version, iv, ciphertext): Promise<string>` uses the same
   AAD. Any failure throws `DraftDecryptError` (exported), with no plaintext and no key
   material in its message.
4. Nothing in this module logs, stores or caches keys or text.
5. Brief-check answers: `version` is a `number`, and must be a positive integer;
   `draftId` must match a UUID (`/^[0-9a-f-]{36}$/i`); anything else throws before any
   crypto. A wrong-length IV in `decryptDraft` throws `DraftDecryptError`. A bad key
   length in `importDraftKey` may throw a plain `Error`.

## Acceptance criteria

1. Round trip of ASCII, an empty string and a 20,000-character text containing emoji.
2. Decryption fails with `DraftDecryptError` when: one ciphertext byte is flipped, the
   version differs, the draft id differs, or the key differs.
3. 1,000 encryptions of the same text give 1,000 distinct IVs.
4. `crypto.subtle.exportKey` on an imported key rejects; a 31-byte key is refused.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
