# 00 — Source of truth, status and reading rules

Source: AmirNet SPEC v0.11 (unified), header and §0, §0.1, §0.2. Translated from the
Hebrew original, which stays outside this repository. Product working title in the
source: "Journal Around the World" (a travel-diary learning game).

**Status line of the source (9 Dec 2026):** three new client decisions; learning
start target no later than **26 Dec 2026**; **blocked for full development and for
release.**

## §0 Source of truth, status and reading rules

- Chapters 1–14 are the active specification. Explicit client decisions in the
  decision table (Appendix A §5) are binding.
- Review fixes from round 0.6 and decisions from 0.7 are already merged into the
  active chapters by domain; no manual layering of versions is needed.
- Appendix A holds the findings-handling matrix, the acceptance tests and the source
  decisions.
- Parts 02–18 of v0.5 are kept for traceability and background only and are **not an
  independent source of truth.** Old wording there about already-closed Q items,
  exam rights, batch release, TTL, backup, evidence timings and AI statuses is not
  binding where the active chapters differ.
- Schema, game and test details in background material that do not contradict the
  active chapters are **planning candidates only, until verified.**
- Any further contradiction is recorded and is **not resolved by the developer as a
  product decision.** If an original requirement is not represented, or ambiguity
  remains, mark a blocker and return it to the spec owner.
- Prototype v0.3 (Appendix C) is the approved design baseline per UX-APP-01. v0.2
  (Appendix B) is historical only. No server state, final content or feasibility may
  be inferred from the prototype.
- §14 is an active specification of the prototype and the review gates. Appendix D is
  the original first independent review report, not a binding requirements source.
- Read §1–14 and Appendix A before historical material.

### Evidence legend (used throughout)

| Tag | Meaning |
|---|---|
| A | Client decision (binding) |
| D | Official documentation / source |
| E | Engineering design or working assumption |
| T | Test not yet performed |
| B | Blocker |
| Q | Product question |

There is a material difference between a documented free path, a design solution,
and actual PASS evidence. No accounts were created, no AI requests were sent, no
service was deployed, and no complete country was actually prepared.

### Binding framing

- Zero operating expense is mandatory. Content creation and review time is an
  independent constraint, not a cloud constraint.
- Target score 134+ is personal, not a promised result.
- Latest start date approved: 26 Dec 2026. Do not present it as a guaranteed
  availability date or as an actual start date.
- Do not set route size or story details beyond the approved sample as if approved.
- Full development is not approved until the blockers are closed.

## §0.1 Authority update, status 0.10

- Chapters 1–14 include fixes following the second review. Appendix E holds the
  decision matrix, new tests, open questions and reproduction calculations; Appendix F
  holds the original second review report. The review report is not a binding
  requirement.
- 0.10 fixes override contradicting historical wording in Appendices A–D, with no
  change to A decisions. No new client decisions were made in that round.
- Earlier "awaiting second review" statuses are historical; the review was received
  and processed.
- The new evidence is file-identity verification, source review, focused
  documentation checks and independent calculations. There are no live provider
  tests, reviewer approval, editor-throughput measurement or final route approval.
  (Editor throughput is no longer required: DEC-29.)
  Demo and model runs described in the second report are the reviewer's runs, not
  the 0.10 author's.

## §0.2 Authority update, 0.11

Three A decisions were received on 9 Dec 2026:

1. **START-WINDOW** (Q17 in Appendix E): latest start date 26 Dec 2026.
2. **DRAFT-REOPEN** (Q15 in Appendix E): reopening a draft that was saved without a
   network may wait for connectivity.
3. **ACCOUNT-OWNER** (Q16): the client (the learner's side) owns the cloud accounts,
   backups and recovery means.

Do not confuse historical Q15 (target institution) with DRAFT-REOPEN; the institution
question gets the id **INSTITUTION**. All three decisions are merged into the active
chapters and Appendix A. Appendix E keeps the pre-decision review state with a
pointer to the update; Appendix G adds calculations and research code, not product
code. No change to the zero-cost, mastery or complete-route-in-advance requirements.
The target date is not evidence that the product will be ready.

Source 0.10 SHA-256: `cae36542f936396ea65e7dd494788ada307e037aa9589f11141fa43365399939`.
