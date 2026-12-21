# Appendix A — Review traceability and binding decisions

Source: SPEC v0.11 Appendix A (§1 findings matrix, §4 extra acceptance tests, §5
product decision log, §5.1 decision tests, 0.6 local research check, 0.6/0.7 sources).
The source numbering skips §2–§3.

## A.1 Review findings handling matrix

"Accepted" means the problem or recommendation justifies a spec fix, not that the
failure happened in a product. "Partially" means the calculation/risk holds under
assumptions but is not proof of infeasibility. "Open" means accepted as a blocker but
evidence or a decision is needed. No finding was rejected without reasoning.

| Id | Decision | Action and dependency | Closing evidence |
|---|---|---|---|
| AUD.A01 | Accepted; verified in official source | Original content only as the planning default; do not re-run the source-exam analyser or hand over a corpus without suitable permission | AUD-T01: licensing dossier and profile based on official guidance |
| AUD.A02 | Partially; estimate not measurement | Full country pilot and throughput by person-hours; no commitment to 3,766 words; Q11 closed: whole route before use starts | AUD-T02: verified reserve, readiness date calculation |
| AUD.A03 | Accepted; quality not yet tested | Benchmark for each decision path and for the input remainder not resolved locally; separate rubrics | AUD-T03; Q12 approves a human rater under conditions, availability not proven |
| AUD.A04 | Accepted; privacy contract blocked | Separate text and feedback, hard TTL, candidate encrypted local save; Q07/Q09 decided, feasibility not proven | AUD-T04 |
| AUD.A05 | Accepted as engineering risk | Immutable vault versions + DB pointer CAS, receipt verification; Q09 | AUD-T05 |
| AUD.A06 | Accepted | Separate RPO/RTO, reconcile after restore, exposure quarantine | AUD-T06; Q09, Q13 |
| AUD.A07 | Accepted; spec contradiction | Separate work from waiting and from gate decision; Q10 closed | AUD-T07, Q10-T01 |
| AUD.A08 | Accepted; core profile verified | Detailed exam profile, listening and writing, no score calibration | AUD-T08 |
| AUD.A09 | Accepted; thresholds are not fact | 24h anchor from the later evidence, 72h from the later recall, targeted exposure; calibration E | AUD-T09 |
| AUD.A10 | Partially; capacity estimates | Budget, queue and debt age; validity and verified replacement; Q10 | AUD-T10 |
| AUD.A11 | Accepted as risk | Server-side rubric and version, permissions, validated output, malicious content check | AUD-T11 |
| AUD.A12 | Accepted; code error reproduced | Fix debt metrics, real time to exam, never infer target from score | AUD-T12 |
| AUD.A13 | Accepted | Ownership table, real restore and email; Q13 | AUD-T13 |
| AUD.A14 | Accepted | Separate request/display time, dedup, TTL; Q14 | AUD-T14 |
| AUD.A15 | Accepted | Server `opportunity_id`, reservation, transaction and idempotency | AUD-T15 |
| AUD.A16 | Accepted | Measure transfer to fresh tasks in every skill, not only training | AUD-T16 |
| AUD.A17 | Partially handled in v0.3 code; UX baseline approved; no visual PASS this round | onend, exam load, focus and lang; save, reset, accessibility and asset gaps remain | AUD-T17, UX-APP-01, V09-T01–08 |
| AUD.A18 | Accepted | namespace, many-to-many mapping, fixture/oracle, Markdown table fix | AUD-T18; no full-coverage claim before testing |
| AUD.A19 | Accepted | Separate publication, applicability, consent and content readiness | AUD-T19 |
| AUD.A20 | Accepted | Denominators, exposure, threshold examples, missing data; no invented readiness % | AUD-T20 |
| AUD.A21 | Accepted | Attempt time separate from decision time, canonical replay | AUD-T21 |
| AUD.A22 | Accepted | Inventory by branch, family and position before start; conservative disqualification | AUD-T22 |

Do not infer that a free provider is unsuitable just because it was not tested. Do not
infer that a possible solution in documentation passed a trial. **There is currently no
end-to-end verified solution for free writing at the required reliability, and no real
editor-throughput measurement.** Both are central blockers not solved by site code
alone.

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** Editor throughput is no longer a blocker;
> content QA is the harness's independent review (a separate session, DEC-38) plus validators. The
> writing-evaluation blocker is unaffected (writing is practice only, DEC-05).

## A.4 Extra acceptance tests — all NOT RUN in the product

The table adds to the matrix; it does not claim all 112 requirements are covered by
runnable tests. Each fixture has content/clock/settings version, input data, expected
result, evidence and role owner. An open Q = oracle blocked until decided; the recent
decisions are not evidence the test passed. Review gates G0–G6 are required before full
handover. In the cloud: synthetic data only until privacy approval; no Paid upgrade.
Developers actually test; the spec author does not deploy.

| Test | REQ groups | Fixture and required result |
|---|---|---|
| AUD-T01 | N01, N09 | Item without licence/processing permission is rejected; profile checked without copied exam text |
| AUD-T02 | N12, N18, S01–S03 | Full country dossier, measure hours/rejections/reserve; all mandatory tasks available or explicit BLOCK |
| AUD-T03 | W01–W07, N14 | Holdout for path and AI remainder in each type, rare correct and wrong, Hebrew feedback; separate CI and denominators; no release of a failing subtype |
| AUD-T04 | N11, N15, W06 | T+30d−1s read allowed after verification; T+30d forbidden even after restore/retry; no reconstructing quote; more local tests below |
| AUD-T05 | P02, S07, N06 | Two devices on the same revision, second KV write before commit; single winner, matching receipt, no overwrite |
| AUD-T06 | N05, N11 | Vault lost on day 10, old DB restore; does not show "saved", uncertain exposure quarantined, no learning failure; RPO/RTO measured |
| AUD-T07 | T04, T12, N17 | Service day with 10 min left of 50 available (40 used), 15 min previous work, essay pending, 8 reviews and 2 debts; previous work 10 min today and 5 tomorrow; after the learner part, continue in the same country per debts; no artificial overrun or gate opening |
| AUD-T08 | E06, E07, P08 | Two different simulations with two identical experimental sections, audio clock, early move-on and expiry; matches official profile |
| AUD-T09 | M03, M04, M09 | Mon 09:00/17:00, Tue 09:01 early; Tue 17:00 possible; +72h, 12h exposure, DST, disqualified item; E windows |
| AUD-T10 | P04, N03, W04 | 60 jobs vs 40/day, 72h outage, UTC reset and expiry; no Paid, queue never credits twice, Q10 |
| AUD-T11 | N04, N14, W07 | Synthetic input with foreign instructions / fake rubric / HTML; no permission change, no raw logs, no wrong evidence |
| AUD-T12 | T01, T10, N12 | Missing last day with a matured review, late product, less than 96h to exam; debt computed and no impossible verification forecast |
| AUD-T13 | P01, P05, P06 | Account owner restores a trial project, email reset, two devices, URL change, SMTP revoked; no dependency on the developer |
| AUD-T14 | E01, N07 | Time 19:02, completion 19:01:59, network back 23:00, day not opened, permission change; sent even without sign-in, only if not completed; expiry at local midnight |
| AUD-T15 | N06, N16, M03 | Different UUIDs, same opportunity, lost response; single receipt, not two evidences / FSRS updates |
| AUD-T16 | G01–G05, R03–R08, L01–L03, W01 | Training vs fresh family in every skill; separate accuracy/time/aid data; do not measure transfer from rote correction |
| AUD-T17 | L01–L03, U06, S07, N19 | Playback fails twice, pause/close/reopen, keyboard, TalkBack, 320/360px; no transcript due to technical failure, no false save |
| AUD-T18 | N03–N19 | Import all 112 0.5 ids, namespaces, positive/negative tests for each A/B, evidence links; no orphan requirement |
| AUD-T19 | P08, P09, N10 | Publication before exam A, applicability between A and B, approval before content, open session, target change; consent stored but no early activation |
| AUD-T20 | E07–E09, N13 | 6/10 decisions, 3/4 and 4/4, 50/80% bounds, exposure contamination; no misleading 100% or uncalibrated score |
| AUD-T21 | M04, M08, W04, N16 | Two submissions a minute apart, the first decided 4 days after the second; replay in any order gives the same result, no fake 72h check |
| AUD-T22 | E06, E07, N13, N18 | 500 items but missing a hard fifth section or repeated experiment; no valid measure starts; withdrawn route disqualified with reason |

## A.5 Product decision log — binding source (A), and remaining open items

Decisions Q01–Q06 are recorded in the active chapters (§3.2, §5.2, §2 Q04, §10 Q05).

| Decision | Approved answer | Affected requirements / tests |
|---|---|---|
| Q07 | Delete from site stores and prevent access and restore from site backups after 30 days; no proof of physical deletion from every internal provider copy | N11, N15, W06; AUD-T04, DEC-T01–02 |
| Q09 | Important that the draft is saved even when closing without internet | P02, S07, N06, N11; AUD-T04–06, DEC-T01–03 |
| Q10a | New tasks in the same country are allowed after the learner's part of previous tasks is done, with no move to the next country before verification | T04, T12, N17, W04; AUD-T07, DEC-T04 |
| Q10b | Delay alert when it starts to endanger the progress pace toward the exam | T10, N17, W04; AUD-T10/12, DEC-T05 |
| Q11 | Whole route ready in advance; no batch launch during learning | N12, N18, S01–S03; AUD-T02/22, DEC-T06 |
| Q12 | Free qualified human rater, no identifying details, with the client's approval | W06, W07, N04, N14; AUD-T03/11, DEC-T07 |
| Q13 | In an exceptional restore from backup, at most one day of confirmed progress may be lost | N05, P06, N16; AUD-T06/13, DEC-T08 |
| Q14a | Late reminder until the end of the same day | E01, N07; AUD-T14, DEC-T09 |
| Q14b | Reminder even on a day she has not entered the site | E01, N07; AUD-T14, DEC-T10 |
| UX-APP-01 (Q08 baseline) | "No problem, just remember the mock-ups need to be built in code"; after v0.3: "approved to continue". Approval of the mock-up baseline, not a full route or product | S01–S07, U01–U06, N19; §14 |
| START-WINDOW (Q17 in App. E) | Latest start date: 2026-12-26 | §1, §3.3, §13.2; V11-T01 |
| DRAFT-REOPEN (Q15 in App. E) | Yes, reopen after network returns, provided the draft was saved | §10.1; V11-T02 |
| ACCOUNT-OWNER (Q16 in App. E) | Me — the client owns the cloud service accounts and access to backups | §11; V11-T03 |

**Open (per source):** UX-FINAL — full story, country route and final assets; actual
exam date; INSTITUTION if 134+ must be tied to exemption at a specific institution.
Q11/Q13, START-WINDOW, DRAFT-REOPEN, ACCOUNT-OWNER are closed. No final vault provider,
human rater or calibration values chosen. Do not re-ask decided questions; do not infer
from the approval that the date is feasible or that accounts exist.
(Repository decisions on these open items: `docs/decisions.md`.)

### A.5.1 New decision acceptance tests (NOT RUN)

| Id | Input and action | Required result |
|---|---|---|
| DEC-T01 | Server-allocated draft, edit while offline, local save, regular PWA/Chrome close, reconnect before expiry | The confirmed local edit text is kept exactly, sync state shown, key and content not stored in plaintext; server receives one version |
| DEC-T02 | Encrypted draft day 29, device off until day 31, old DB restore, device clock change, open | Expired text cannot be shown or re-sent; not recoverable through site backups; local encrypted copy cleaned next opportunity; no TTL extension |
| DEC-T03 | Full writing on device A, device B changes the same version, disconnect/timeout, network returns; plus quota/close during commit | No silent overwrite, both valid versions shown if needed, true local/cloud/error status; document the loss window before commit and a fast-save test |
| DEC-T04 | Service day with 10 min left of 50 (40 used), 15 min old work, another essay submitted, reviews and simulation day; next day after 5 min of old work only pending remains | Completes 10+5 min first; waiting does not block allowed allocation in the same country; debts before new words; gate does not open; no overrun except for an actual simulation and analysis |
| DEC-T05 | Two jobs of the same age; the first has enough slack, in the second the delay breaks the time envelope; a no-date scenario | Risk alert only on the second per a calibrated model; waiting status always visible; no invented personal forecast without data |
| DEC-T06 | First country dossier verified but mandatory content / simulation branch missing in a future country | No release for learning use; pilot marked internal; inventory blocker and conditional date, no partial deployment |
| DEC-T07 | Free human rater, client approval missing/refused/given, text contains an identifier, unverified rubric | No sharing before all conditions; no identifiers, evaluation valid only after PASS, deletion path and documentation; no payment or unverified fallback |
| DEC-T08 | Good backup 23 hours old, disaster; another scenario where cron failed and the backup is 25 hours old | First: proven restore and loss ≤24h; second: visible requirement failure and no release approval; no restore of raw answers or uncertain exposure as fresh |
| DEC-T09 | Send at 19:02, network returns 23:00, and another scenario after local midnight | Until end of the same day only; no new message created for a past day; dedup and completion-race measurement |
| DEC-T10 | A day with no sign-in at all, a completed day, a submitted day with only checker waiting and no more work | Reminder for a day not started; no reminder for a finished day or for server-only waiting; if another required task exists, yes |

All tests need fixtures, version, clock, result record and role owner; do not add them
to the count of tests run. The 112 original base ids are kept; this table adds
requirement refinements and 10 scenarios.

## A.6 Local research check in round 0.6 (historical record)

The original ZIP was opened; only `gate_research.py` was extracted, without the exam
corpus. The model's `run` function was run over 720 identical combinations, original
vs a measurement-only fix: replacing `if d in missed: continue` with computing
`backlog=sum(x['due']<=d for x in words); peak=max(peak,backlog)` before `continue`.
Result: 54 runs with a different final debt, max gap 62; 2 with different `peak_due`;
0 with a change in verified count. Example 28.2.2027/stress/100/ever/seed 9: backlog
0→62; verified 111 in both. This is a debt-metric check, not a learning improvement.
The fixed `peak_due` includes absence days; `blocked_days` means "days with a word
budget where the limit blocked", not all blocked days. The 1,200 runs include 360
overlapping per the review report; not 1,200 independent experiments. The 162 scenarios
are sensitivity calculations. Old CSV/code kept as historical evidence; do not use old
backlog/peak columns as corrected data. No real FSRS model, time/content-preparation
measurement or personal forecast. A full model update is needed after the pilot and
product decisions; never fill gaps in real data with disguised assumptions.

## A.7 Sources opened in rounds 0.6 and 0.7 (7 Dec 2026; historical)

- https://www.nite.org.il/using-practice-tests/ — usage limits and permission; direct source for A01.
- https://www.nite.org.il/other-tests/amirnet/tips/ and https://www.nite.org.il/other-tests/amirnet/faq/ — structure, question times and adaptivity.
- https://developers.cloudflare.com/kv/platform/pricing/ — 1,000 writes/day, overage stops on Free; https://developers.cloudflare.com/kv/concepts/how-kv-works/ — eventual consistency; https://developers.cloudflare.com/kv/api/write-key-value-pairs/ — supported expiry, not proof of physical deletion.
- https://developers.cloudflare.com/workers-ai/platform/pricing/ — 10,000 neurons, UTC reset, some models paid; https://developers.cloudflare.com/workers-ai/platform/data-usage/ — check terms and exceptions before choosing a path.
- https://developers.cloudflare.com/workers/platform/limits/ — 10 ms CPU and 100k requests/day on Free.
- https://supabase.com/docs/guides/platform/free-project-pausing — pause and reactivation, not proof of practical restore.

Added in 0.7:

- https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria — local storage, best-effort vs persistent, eviction and private mode.
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology — transactions, offline storage; sync is not built in.
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API and https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams — encryption API and secure context; not proof of a key architecture or full retention.
- https://developers.cloudflare.com/kv/api/write-key-value-pairs/ and https://developers.cloudflare.com/kv/platform/limits/ — expiry, consistency and limits.
- https://www.rfc-editor.org/rfc/rfc8030 — Push TTL; no guarantee of delivery time or clearing a displayed notification.

**Historical 0.7 status (not current):** other sources are in 0.5 and the review report;
no claim each was re-verified. Card-free sign-up, API, email, push, restore, rater and
content quality were not actually tested. Site code unchanged. 0.7 was an updated spec
response to the review, not a frozen version or 100% feasibility approval.
