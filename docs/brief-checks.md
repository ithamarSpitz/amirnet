# Brief-check record

`harness brief-check` runs on Codex only. When Codex is out of quota, the operator may
approve a substitute read-through with another provider, using the harness's own
`readthrough_prompt` and `parse_readthrough`/`compare_readthrough`.

## Sprint 4 (2026-12-11)

Codex weekly limit 99% until 2026-12-13; reset credit kept unused. Operator approved a
substitute read-through with agy (`gemini-4-hydrogen-high`, plan mode). Headless agy
refuses shell commands without an allow rule, so the relevant repository files were
given inline and agy used no tools.

| Task | Verdict | Questions and answers |
|---|---|---|
| S04-T1 | OK, reads as intended | none |
| S04-T2 | one question | Missing or empty migrations dir? → it is a problem; only top-level `.sql` files are checked (Decision 1). |
| S04-T3 | OK, reads as intended | none |
| S04-T4 | four questions | Which local checks → the CI list (Decision 4); rate-limit numbers → keep defaults and record them (5); rollback → revert on `main`, push, re-run Deploy (6); smoke test → operator OK, test user deleted afterwards (7). |
| S04-T5 | five questions (fresh Claude reader, `claude -p`, plan mode, read-only tools; agy out of quota) | Missing `t()` key → also fail on `[[`; act warnings may be ignored; clock unpinned, every weekday selected; no test ids, query by role/label/`t()`; repeated fatigue question → answer again plus `it.todo` (Decision 4). |

### Same-provider reviews (DEC-29)

Operator approved on 2026-12-11 running sprint 4 on Claude only (agy, Codex and Cursor
out of quota). Every review in which Claude reviewed Claude's work is listed here. A Codex
cross-provider re-review of the merged sprint 4 diffs is required before any go-live
step.

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
| S04-T1 | claude | claude (Cursor tried first, out of quota) | pending (Sunday 2026-12-13) |
| S04-T5 | claude | claude (Cursor tried first, out of quota; 2 attempts) | pending |
| S04-T2 | claude | claude | pending |
| S04-T3 | claude | claude | pending |
| S04-T4 | claude | claude | pending |

## Sprint 5 (2026-12-11)

Codex and agy out of quota; operator approved Claude for writing and reviewing this
sprint, with all content `pending_cross_provider` until the Codex review. Read-through by
fresh Claude readers (`claude -p`, plan mode, read-only tools) on T1, T2, T3 (template
for T4–T7), T8 and T9. Dependency-only questions count as passed; the rest are answered
in the briefs.

| Task | Verdict | Answers |
|---|---|---|
| S05-T1 | 3 questions | state location either way; sign-up also asks; no midnight reset (Decision 4) |
| S05-T2 | 5 questions | batch id `story` rejected; `packId` `country-<id>`; empty stations dropped; `countryId` and `version` checks (Decision 6) |
| S05-T3..T8 | 5 + 5 questions | short POS codes in ids; `too_basic` rare; offsets end-exclusive; match families; `over_cap` for ch-b06 (Decision 7) |
| S05-T9 | 6 questions | up to 30 stations in c4; inflected lemmas; passages use 3+; adjacency within a station (Decision 5) |

### Same-provider reviews (DEC-29)

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
| S05-T1 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T2 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T3 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T4 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T5 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T6 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T7 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T8 | claude | claude | pending (Sunday 2026-12-13) |
| S05-T9 | claude | claude | pending (Sunday 2026-12-13) |

Notes: Cursor was disabled on 2026-12-11 (named models out of usage). S05-T7 (`ch-b05`)
failed Claude review three times (ambiguous typed prompts, inaccurate explanations,
`sexual` excluded as `offensive`); its brief gained Decisions 8–9 and it passed after
`harness retry`.

## Codex cross-provider review plan (Sunday 2026-12-13)

Required before any go-live step (operator, 2026-12-11). One read-only Codex call per
unit, each answering only with a compact verdict to save the fresh weekly quota:

    VERDICT: PASS | FAIL
    FINDINGS: at most 5 lines, `<id>: <problem>` (blocking issues only)

Units: the merged sprint 4 diff (one call); sprint 5 batches `ch-b01`..`ch-b06` (one
call each, batch file plus its Hebrew partner and the brief); the Switzerland story
(one call); the S05-T1/T2 code diff (one call); the merged sprint 6 drafts diff, `7fe762c..81c8577`
less brief commits (one call for S06-T1 SQL and its tests, one for S06-T2..T7 code); the merged sprint 7 simulations diff `4d1ab4d..9c0847f` (one call for S07-T3 SQL
and tests, one for the other code); `bank-v1` (one call: both bank files and the
S07-T2 brief), which moves to `passed` only on PASS. A batch or story moves to
`review_status: "passed"` only on PASS; FAIL findings are fixed and re-checked.

## Sprint 6 (2026-12-11)

Fresh Claude readers on all seven briefs (Codex and agy out of quota). Every question was
answered in the brief's "Brief-check answers" decision; dependency-only questions count as
passed.

| Task | Questions | Answer summary |
|---|---|---|
| S06-T1 | 5 | `invalid_input` (22023) for bad bytes; check order; `draft_now` grants; backups moot (DEC-21) |
| S06-T2 | 5 | array-or-object RPC results; memory store enforces byte limits; no list order |
| S06-T3 | 3 | UUID and positive-integer checks before crypto; bad IV → `DraftDecryptError` |
| S06-T4 | 4 | `globalThis.indexedDB`; read errors `unavailable`; stubbed quota test |
| S06-T5 | 8 | `schedule` returns cancel; save-time conflict; ignore updates while locked; `deleteExpired` on start |
| S06-T6 | 7 | optional `schedule`/`persistence`; `local` may be null; done needs cloud save |
| S06-T7 | 5 | lazy IndexedDB open; null `local` on failure; memory draft fallback |

### Same-provider reviews (DEC-29)

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
| S06-T1 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T2 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T3 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T4 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T5 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T6 | claude | claude | pending (Sunday 2026-12-13) |
| S06-T7 | claude | claude | pending (Sunday 2026-12-13) |

Notes: all seven passed Claude review. S06-T1 used its three attempts on one existing
test, the `security.test.ts` isolation check, which read every table as a learner and
hit the closed draft tables. Its brief gained Decision 6 (skip closed tables, pinned to
exactly the three draft tables) and it passed after `harness retry`. T4, T5 and T6 took
2, 2 and 3 attempts within budget. Main after merge: 369/369 tests, all checks green.

## Sprint 7 (2026-12-11)

Fresh Claude readers on all nine briefs after the 17:10 reset (Codex and agy out of
quota). Every question was answered in the brief's "Brief-check answers" decision;
cross-task shapes (summary input, store rows, session API) were fixed in the briefs.

| Task | Questions | Answer summary |
|---|---|---|
| S07-T1 | 7 | stems and passages only; `rejected` never loads; one id namespace; partner by `bankId` |
| S07-T2 | 4 | practice texts include sense examples and story passages; 180–260 words enforced |
| S07-T3 | 6 | paused close → `not_active`; finish auto-expires position 6; `sim_now` definer |
| S07-T4 | 6 | `readinessSummary` input shape; `byTypeLevel`; status strings; reason order |
| S07-T5 | 7 | migration wins on shapes; shared memory state; `pausedRemainingMs`; private helpers |
| S07-T6 | 7 | `subscribe`/`getState`; `begin(mode)`; `paused`; `disqualify`; abandon re-inits |
| S07-T7 | 6 | `begin(mode)`; stay on question; clock shown; in-page exit confirm |
| S07-T8 | 6 | allocated from bank else `CORE_PLAN`; per-level lines; own error keys |
| S07-T9 | 5 | `simBank` test prop; memory sim fallback; settings gate kept |

### Same-provider reviews (DEC-29)

| Task | Implementer | Reviewer | Codex re-review |
|---|---|---|---|
| S07-T1 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T2 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T3 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T4 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T5 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T6 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T7 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T8 | claude | claude | pending (Sunday 2026-12-13) |
| S07-T9 | claude | claude | pending (Sunday 2026-12-13) |

Notes: all nine passed Claude review. T2 (`bank-v1`), T6 and T7 took 3, 3 and 2 attempts
within budget. S07-T6 waited on Claude's 5-hour window (real quota, 18:10–22:09); the
run continued by itself after the reset. `bank-v1` (18 sections, 69 questions) is
`pending_cross_provider`, so the app shows "no simulation available yet" until it
passes. Main after merge (9c0847f): 477/477 tests, all checks green.

## Codex cross-provider review results (2026-12-13)

Read-only `codex exec` per unit in a throwaway worktree; three rounds on code (fixes on
branch `review-fixes`, merged at 53f7d14) and two on content (fixes by the harness in
`sprint-07b-review-fixes`, Codex implementing and Claude reviewing).

| Unit | Round 1 | Latest | Outcome |
|---|---|---|---|
| S4 deploy diff | FAIL (5) | FAIL: 1 blocker, 3 major, 1 minor | all five fixed after the latest round (re-check below) |
| Switzerland story | PASS | — | `passed` |
| ch-b01..b06 | FAIL (5 each) | FAIL (5 each) | `passed` under DEC-32 with `excluded_by_review` |
| bank-v1 | FAIL (5) | FAIL (5) | `passed` under DEC-32; 5 of 18 sections held back |
| S5 code | FAIL (4) | FAIL: 1 major | follow-up (preview-only path) |
| S6 drafts SQL | FAIL (3) | FAIL: 3 major, 1 minor | majors fixed (one lock mode; re-check after reads) |
| S6 drafts client | FAIL (5) | FAIL: 4 blocker, 1 major | Writing hidden (`VITE_SHOW_WRITING`); follow-up |
| S7 SQL | FAIL (4) | FAIL: 1 blocker (client flag resend) | follow-up; simulation unreachable while the bank lacks inventory |
| S7 code | FAIL (5) | FAIL: 5 major | follow-up; same reason |

Uncapped sweep (DEC-32 closure, 17:05–17:13): every unit fully checked.

| Unit | Items | Excluded (round + sweep) |
|---|---|---|
| ch-b01 | 84 | 37 |
| ch-b02 | 81 | 21 |
| ch-b03 | 87 | 39 |
| ch-b04 | 83 | 48 |
| ch-b05 | 57 | 29 |
| ch-b06 | 114 | 73 |
| bank-v1 | 69 questions / 18 sections | 18 sections |

Shown after the sweep: 33 senses, 88 exercises, 39 stations; bank-v1 shows no section,
so the simulation reports none available. Gate re-checks: S6 drafts SQL PASS (17:16).

### Follow-up list

- s5-code: [major] src/screens/Play.tsx:47: Turning off preview on the same signed-in account strands saved tasks for still-pending batches. Play shows “missing” and Today keeps carrying the task forward as the next item, blocking later work.
- s6-code: [blocker] src/drafts/draftSession.ts:121: Expiry waits behind pending uploads, and resuming the tab skips validity checks, so the key and plaintext can remain available past server expiry
- s6-code: [blocker] src/drafts/draftSession.ts:376: A stalled upload blocks newer edits from reaching IndexedDB, so closing or refreshing the tab can lose those edits
- s6-code: [blocker] src/drafts/draftSession.ts:231: The acknowledgement checks and replaces the local record in separate transactions, so it can erase a newer edit from another tab
- s6-code: [major] src/drafts/draftSession.ts:258: Startup decryption already in flight can restore plaintext to session state after close
- s6-code: [blocker] src/drafts/draftSession.ts:234: A session can upload another tab’s text from shared IndexedDB, then display its own different text as cloud-saved and enable Done
- s7-sql: [blocker] src/sim/simSession.ts:617: The stores now preserve answers on flag-only saves, but the flag button still resends the tab’s cached choice when one exists. Flagging from a stale tab can silently overwrite a newer saved choice and outcome.
- s7-code: [major] src/screens/Simulation.tsx:103: Resuming on a phone after the final section expires can count the run as valid because initialization finishes it before the device check runs
- s7-code: [major] src/sim/simSession.ts:348: Refreshing before the offline timer fires loses the outage start time, so reconnecting after more than 30 seconds offline can leave the run eligible for readiness
- s7-code: [major] src/sim/simSession.ts:480: If the server-time request fails after a forward clock jump, the client can close an unanswered section before its server deadline
- s7-code: [major] src/screens/Simulation.tsx:97: Leaving the simulation screen stops automatic advancement, so a learner can take a long break across a section deadline and still have the run count as continuous
- s7-code: [major] src/screens/Simulation.tsx:139: If a section expires while offline, reconnecting leaves the run on an error screen whose only recovery button abandons it
- s6-sql: [minor] src/db/drafts.test.ts:148: exact-expiry test converts a microsecond timestamp through a JavaScript Date and can flake.
- content coverage (DEC-32, no item excluded): ch-b01 second senses of hire, tie, division, literature; ch-b03 graduate (degree holder), moral (lesson), grade (school year); ch-b05 association (connection).
- known limits: a sense with three families may lack a fresh family for a second delayed check; the country gate during a partial rollout; tasks of a withdrawn batch show "missing".

## Sprint 07c and the second uncapped sweep (2026-12-14)

07c fixed the held-back items (Codex implemented, Cursor `auto` reviewed; T2 reviewed by
Claude). After Codex's 5-hour quota ran out mid-run the harness let Cursor review its own
work (T2, T4, T7, T6); the run was stopped before merging, T4/T6/T7 failed a Codex
re-review, were retried with the findings in their briefs, and passed a cross-provider
review. Merged at c865522.

A second uncapped Codex sweep then checked every item of every unit (all counts complete).
Each unit's `excluded_by_review` is now exactly what this sweep flagged
(`sweep-2026-12-14-*` ids).

| Unit | Excluded before | Excluded now | Returned | Newly flagged |
|---|---|---|---|---|
| ch-b01 | 37 | 35 | 16 | 14 |
| ch-b02 | 21 | 12 | 14 | 5 |
| ch-b03 | 39 | 28 | 19 | 8 |
| ch-b04 | 48 | 31 | 29 | 12 |
| ch-b05 | 29 | 27 | 18 | 16 |
| ch-b06 | 73 | 55 | 29 | 11 |
| bank-v1 | 18 sections | 18 sections | 0 | 0 |

Shown now: 41 senses, 119 exercises, 54 stations (was 33 / 88 / 39); the simulation still
has no section. "Newly flagged" items passed the 2026-12-13 sweep: Codex sweeps are not
deterministic, so each sweep is a sample, not a proof.

## Sprint 07d and the bank sweep (2026-12-14)

07d (bank-v1) merged at 6f69d21: Codex implemented, Cursor reviewed (an earlier Cursor-only
attempt was stopped by the self-review guard). The uncapped Codex sweep of all 69 questions
then flagged 22 (was 49): 13 of 18 sections stay held back (was 18), 5 return. A fresh
simulation run still needs more sections, so the Simulation screen still offers none.

## Sprint 07e, 07f and the DEC-33 bank gate (2026-12-15)

07e and 07f merged (Codex implemented, Cursor reviewed). With per-question exclusions
(DEC-33), bank-v1 serves 13 of 18 sections (8 of them with one question dropped); the 5
held back are sentence-completion sections with 2-3 flagged questions, so a fresh run
(3 sentence-completion sections per level) is not yet possible. 07d2 fixes the 22 questions.

## Sprint 07d2 and the fourth bank sweep (2026-12-15)

07d2 merged at c21a49d (Codex implemented, Cursor reviewed; recovered from a harness
false-FAIL parse). The uncapped sweep flagged 10 of 69 questions; under DEC-33 bank-v1
serves 16 of 18 sections. Held: sim-sc-l1-2 and sim-sc-l3-3 (2 flags each). Levels 1 and 3
have 2 of the 3 sentence-completion sections a fresh run needs; 07d3 fixes the 10.

## Sprint 07d3 and the fifth bank sweep (2026-12-15)

07d3 merged at cdf7ed8 (Codex implemented, Cursor reviewed, attempt 3). The uncapped
sweep flagged 6 of 69 questions, at most one per section, so under DEC-33 bank-v1 serves
all 18 sections (6 with one question dropped and a scaled time limit) and
`hasFreshInventory` is true: the Simulation screen offers a full fresh run.

## Sprint 07g and the agy sweep (2026-12-15)

07g merged at 1b3fe42 (T1/T3/T4/T5 Codex implemented, Cursor reviewed; T2/T6 agy
implemented, Claude reviewed). Claude co-authored every ch batch (S05, S07B attempts), so it
is not an independent sweeper for them. agy (Gemini, never an author of ch-b01/b03/b04/b05)
swept those four batches item by item with the files inline and no tools: all exercises
checked, 4 flagged (ch-b01 2, ch-b03 1, ch-b04 1, ch-b05 0). Shown Switzerland content: 41
senses / 119 exercises -> 130 / 379. ch-b02 and ch-b06 keep their second-sweep lists until a
non-author provider (Codex or Cursor) sweeps them.

Pending (operator, 2026-12-15): after the Codex weekly reset (2026-12-20), an uncapped
Codex sweep of all six ch batches as a second opinion on the agy sweep; ch-b02 and ch-b06
are cleared only by that sweep (or by Cursor's).
