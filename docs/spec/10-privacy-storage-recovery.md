# 10 — Privacy, storage and recovery

Source: SPEC v0.11 §10, §10.1 (incl. B01, B05/B06, "Drafts, expiry and local save —
Q07/Q09", B07/B14), §10.2 ("Recovery — Q13").

## §10 Retention

**A — Q05/Q05a decided:** keep results and feedback long-term; **delete the text of
essays and open answers after 30 days.**

- **E:** measure 30 days (30 × 24 h) from the server creation time of the text/draft,
  with no extension due to reading, re-check attempts or copying. A genuinely new
  attempt at an independent task is a separate record; every edit or version in the
  same draft lineage keeps the original expiry; never duplicate existing text to reset
  TTL.
- After expiry: never show the text or send it for another check; existing result and
  feedback that do not reconstruct the text stay available. If a check is still
  pending, mark technical expiry and plan an equivalent alternative exercise without
  recording failure or success.
- The OPERATIONS design separates raw text from evidence and results. After expiry, no
  copy of raw text may remain in another version, feedback, AI queue, log or automatic
  export. Long-term feedback minimises answer quotes and identifying details.
- **Q07/Q09/Q13:** deletion from site stores and non-recoverability from site backups
  after 30 days; local save while offline; in an exceptional disaster up to 24 hours
  loss of confirmed progress. The draft and backup contracts below require
  verification; do not promise physical deletion from every internal provider copy.

## §10.1 Storage, sync and privacy contracts

- **A/Q07:** delete text after 30 days from site stores and prevent access and
  restore from site backups; keep result and feedback without reconstructing the
  text. No proof of physical deletion from every cloud-provider internal copy is
  required; no permission to keep plaintext in active stores.
- **A/Q09:** a draft must survive closing the site even with no network.
- **A/Q13:** only in an exceptional disaster, maximum progress loss of one day; no
  permission to lose confirmed progress in a regular fault.
- **A/ACCOUNT-OWNER:** the client owns the accounts and access to backups; an
  ownership, permissions and restore drill is still required. Do not promise physical
  deletion from a provider that did not commit to it.

**Draft identity (E candidate):** draft id, `created_at`,
`expires_at = created_at + 30*24h`, fixed for all edit versions in the same task; a
genuinely new attempt at an independent task is not a copy of an old draft. No TTL
extension due to edit, retry, read or copy. Draft identity = assignment + attempt
lineage; never auto-reset time due to a character change.

- Server time threshold: from `expires_at`, deny read/write/send; late output does not
  store text or a reconstructing quote.
- Cache and worker hold no raw text; `no-store`; no body in
  URL/telemetry/trace/log/backup/export. Feedback data derived from error code, rules
  and general examples, with no quotes that reconstruct an answer, even one word.
- Regular AI provider with no gateway logging / stateful / batch unless checked
  separately; filter identifiers as much as possible; never promise absolute
  anonymity.
- No persistent plaintext in localStorage, Cache API, service worker or backup paths.
  A volatile-only draft does not satisfy Q09.
- UI distinguishes typing, local save completed, cloud saved, error and expired draft.
  Closing before the server receipt is not a loss if the local save completed. Never
  show a false save. Also test fast close before the local transaction finishes.

### B01 — expiry storage

The original KV candidate is not sufficient as written. **D:** Cloudflare docs (9 Dec
2026) do not support an expiry target less than 60 seconds in the future, for both
absolute expiration and `expirationTtl`. Do not work around by extending key or text
lifetime.

- **Alternative E1 (to trial):** store ciphertext versions with a storage expiry that
  is not the decryption authority, and a per-lineage key allocated in advance, kept
  outside backups and revoked/destroyed at the original time. Active ciphertext must
  also be deleted per the Q07 contract; leaving a temporary undecryptable encrypted
  copy needs checking against the decision, not automatic approval.
- **Alternative E2 (to trial):** SQLite-backed Durable Objects on the Free plan with a
  separate key service, with no restore path that revives a key; DO docs/account not
  re-checked here.
- **No final provider choice.**
- In every alternative: immutable revision, DB CAS on `expected_revision`, acceptance
  only after storage and atomic pointer confirmation, idempotent retry, visible
  conflict, orphan without expiry extension, authenticated read. Tests at T−61/60/59/1s
  with delay and network; if not saved to cloud show "local only", not "submitted".
  Never give a hash of short plaintext; integrity check only of a randomised encrypted
  envelope. No raw text in DB/backup. Measure write budget, latency and deletion.
  Source: https://developers.cloudflare.com/kv/api/write-key-value-pairs/

### E/B05 — opportunity identity

- Canonical slot identity `user_id, plan_version, task_slot_id, attempt_ordinal` is
  unique; atomic server allocation returns the same `opportunity_id` to two competing
  requests, with nonce, `task_version`, `evidence_type`, reservation, expiry.
- An allowed correction attempt gets a new ordinal only after a canonical decision on
  failure/disqualification/alternative.
- Uniqueness: one valid result per `opportunity_id`, independent of the
  `accepted_attempt` value; unique `operation_id` for retry. A client UUID is not
  enough.
- Evidence/FSRS/unlock changes are transactional or idempotent replay. Allocation,
  uncertain delivery, display, submission and decision are separate. Never collect
  text for dedup.
- Before restore, open the UI only after verifying schemas, auth, RLS, expiry,
  pointers/jobs/receipts, keys and exposure; loss is shown without learning failure.

### B06 — exposure after loss

Never rely on an exposure log lost within the same RPO window. Candidate: keep in
advance, outside the loss window, a manifest of families allocated for the backup
period; before delivery there must be a verified external record, or quarantine the
whole set of possible families per a surviving manifest. If the set cannot be known,
possibly-exposed items are not used as a fresh measure. Quarantine reserve is part of
capacity. An unlock lost in an exceptional disaster is reported as data loss, not
forgetting. Blind restore test without delivering the lost branch.

### Drafts, expiry and local save — Q07/Q09

**Do not implement full offline learning.** The approved exception is local save when
disconnected in the middle of writing. Candidate:

- Before writing starts, the server allocates `draft_id`, creation and expiry times,
  and an encrypted / access-protected key with a validity, not stored in site backups.
  The key is available to the client in memory only during an authenticated writing
  session.
- IndexedDB stores ciphertext only, with a unique nonce/IV per encryption, opaque id,
  version, expiry and sync state; AES-GCM via Web Crypto in an HTTPS context; AAD binds
  draft id and version.
- No persistent decryption key in IndexedDB, localStorage, cache, export or backup.
  No derivation from a permanent key that would allow recovery after expiry.
- Requesting persistent storage is not a retention guarantee.
- Immediate local save on change, transaction ordering, fallback to last confirmed
  version if a write failed, rate and latency checks; do not rely on `unload` /
  `beforeunload` only. Prove regular close, refresh, Chrome/PWA close, disconnect and
  reopen.
- Device-only save is not cloud sync or backup. If storage permission is not granted,
  the browser is private, or resources are low, show a warning before writing and an
  accurate status; never present the save requirement as achieved.

**Reopen:** after reopening, connection, identity verification, server-clock check and
expiry check are needed before receiving the key and decrypting; **do not show a local
draft at offline startup.** **A/DRAFT-REOPEN:** the client approved reopening only
after the network returns, provided the draft was saved. Saving during disconnect and
close stays mandatory; decryption after offline startup is not required.

- Encryption, key availability and expiry are still E/T; never rely on device clock
  alone.
- During a session left open without network, key renewal after expiry is prevented,
  and the UI closes the view and clears the in-memory key at the known time; a reliable
  clock, clearing during process suspension, or blocking a user with dev tools cannot
  be guaranteed. Before resuming display after suspend/visibility change, verify
  validity; with no network and an unreliable clock, block decryption/display until
  verified.
- Never extend TTL for retry/edit/restore. Server expiry wins; key and active content
  are revoked from it.
- A local encrypted copy no longer decryptable through the app is deleted on the next
  open/cleanup; a switched-off device cannot run cleanup. Never promise physical
  removal from every provider or device.
- Secrets are not in logs, feedback or backups. Tests with changed system clock,
  version rollback, cache and XSS are required. **Synthetic data only until PASS.**

**Reconcile on reconnect** against revision and receipt: never overwrite another
version; on conflict show both valid versions to the learner to choose, never silently
merge text. If expired, do not send for processing even if queued; show the need for
an equivalent alternative exercise.

- No raw text in DB or site backups; long-term feedback uses general examples, not
  quotes that reconstruct an answer.
- A separate KV budget is needed for keys, versions, orphans, reads and retries. The
  1,000 writes/day Free limit is unaffected by local IndexedDB saves; the number of
  cloud saves is limited by debounce, version coalescing and local/cloud marking.
  Never block typing due to quota; never claim synced.
- Encryption, key rotation, permissions, Worker time limit and expiry/restore tests
  are a technical gate, not proof given now.

### B07/B14 — minimal permission matrix (E)

| Role | Access |
|---|---|
| Learner | read/write own data per opportunity and validity |
| Planning service | metadata and evidence, no text |
| Vault service | temporary key and text only for a valid identity/opportunity |
| Grading service | minimal approved input and a proposed decision; does not write achievements |
| Decision service | evidence and versions; no general key |
| Reminder service | day state and target subscription only |
| Backup | filtered events and metadata; no text and no draft keys |
| Restore | separate, time-limited authority |

- Do not assume RLS protects the service role; prove separation of credentials and
  operations, two synthetic identities and negative tests, also after restore.
- Combined audit of feedback, error codes, content keys, hashes and backups against
  reconstruction / guess-verification of a short answer. No plaintext fingerprint;
  general pedagogical info is allowed, not fields that reconstruct text.
- DRAFT-REOPEN decision is closed; verification of the save and expiry mechanism is
  still open.

## §10.2 Disaster recovery — Q13

- The maximum 24-hour loss in a disaster refers to **confirmed progress.**
- **E candidate:** selective encrypted backups of learning events, evidence, exposure
  ledger, achievements and plan **at most every 12 hours** to leave margin for a
  scheduling failure; check the age of the last good backup and RPO metrics live.
- A backup counts as good only after integrity and restorability are verified, not
  after the cron started. If age approaches 24h, operational alert and activation of a
  verified alternative backup path before the breach.
- If progress cannot be protected, do not keep confirming progress in the cloud as if
  RPO were guaranteed; stopping confirmation and continuing limited local work is an E
  candidate only, with a UX impact that needs checking and a decision if there is no
  alternative. If exceeded, RPO FAIL; an alert alone is not enforcement.
- Stopping new confirmations does not by itself protect events confirmed earlier and
  not yet backed up; an independent verified copy covering them before the risk
  threshold is needed, or the architecture does not meet the requirement.
- Measure the age of the last truly restorable copy, also on a day the cron did not
  run. Check rotation quotas and egress for 62 backups in a long month; consider
  incremental or compact snapshots by measurement, do not assume enough volume.
- No answer body or draft decryption key in backups. Never require the client to back
  up manually every day.
- After restore compare version, quarantine uncertain exposure, replay, auth and RLS;
  never charge a learning failure due to loss.
- Draft loss from intentional deletion, loss of the device itself or a vault provider
  is a separate case, not automatically covered by the 24h requirement.
- Define RTO and measure it in a pilot; never promise an untested restore time.
