# Traceability: source spec → English parts

Source: `AMIRNET_SPEC_v0.11_UNIFIED.he.md` (Hebrew, 3,237 lines; kept outside this
repository). Every source line belongs to exactly one row below, so nothing is dropped.
Line ranges are inclusive and refer to the source file.

Status values:

- **full** — translated close to sentence level; tables, ids, numbers and links kept.
- **condensed** — every id, table, number, decision, test and source link kept; prose
  shortened.
- **described** — content not copied (Hebrew-bearing code or protected material); what it
  contains and where it matters is recorded instead.

## Authoritative parts (§0 says these govern)

| English part | Source sections | Source lines | Status |
|---|---|---|---|
| `00-authority-and-status.md` | header, §0, §0.1, §0.2, evidence legend | 1–18 | full |
| `01-scope-and-constraints.md` | §1 | 19–24 | full (+ one marked repository note) |
| `02-exam-profile.md` | §2, "exam structure change", §2.1 | 25–55 | full |
| `03-learner-journey-and-planning.md` | §3, §3.1–§3.3 incl. Q10 | 56–79 | full |
| `04-content-and-quality.md` | §4, §4.1–§4.4 incl. Q11 | 80–123 | full |
| `05-algorithms.md` | §5, §5.1–§5.4 | 124–190 | full |
| `06-game-world.md` | §6 | 191–209 | full |
| `07-screens-and-ui-states.md` | §7 | 210–237 | full |
| `08-simulations-and-readiness.md` | §8, §8.1, §8.2 | 238–255 | full |
| `09-delivery-gates.md` | §9, §9.1 | 256–262 | full |
| `10-privacy-storage-recovery.md` | §10, §10.1, §10.2 | 263–286 | full |
| `11-operations-ownership-notifications.md` | §11 incl. Q14 | 287–296 | full |
| `12-open-evaluation-ai-security-quotas.md` | §12, §12.1 | 297–309 | full |
| `13-content-feasibility-plan.md` | §13, §13.1–§13.5 incl. §13.2.1, §13.2.2 | 310–381 | full |
| `13b-verification-dependencies-sources.md` | §13.6, §13.7, §13.8 | 382–423 | full |
| `14-approved-prototype-and-review.md` | §14, §14.1–§14.6 | 424–492 | full |
| `A-findings-acceptance-decisions.md` | Appendix A: findings matrix, AUD-T01–T22, extra tests, decision log, DEC-T01–T10, 0.6/0.7 sources | 493–622 | full |
| `G-start-window-research.md` | Appendix G, §G.1–§G.5 (research code and CSV verbatim) | 3103–3237 | full |

## Background parts (historical; active parts win on conflict)

| English part | Source sections | Source lines | Status |
|---|---|---|---|
| (in `background/02-…`) | Appendix B header and status note | 623–626 | full |
| `background/02-requirements-matrix-v05.md` | Part 02 `REQUIREMENTS.md`: 112 requirement ids P, D, V, M, G, R, L, W, S, U, T, E, N and test templates | 627–762 | full |
| `background/03-04-learning-protocol-and-content-qa-v05.md` | Part 03 `LEARNING_PROTOCOL.md`, Part 04 `CONTENT_QA.md` | 763–892 | condensed |
| `background/05-06-story-ux-and-architecture-v05.md` | Part 05 `STORY_AND_UX.md`, Part 06 `OPERATIONS.md` (architecture diagram, data contracts, interfaces, quotas, G0–G5) | 893–1081 | condensed |
| `background/07-08-validation-and-research-v05.md` | Part 07 `VALIDATION_PROTOCOL.md`, Part 08 `RESEARCH.md` | 1082–1275 | condensed |
| `background/09-10-self-review-risks-v05.md` | Part 09 `REVIEW.md` (Q01–Q06, R01–R42, plan), Part 10 `exam_audit.csv` | 1276–1439 | condensed (Part 10 table full) |
| `background/11-16-research-data-and-code-v05.md` | Parts 11–13 CSVs (verbatim), Part 14 `research_model.py`, Parts 15–16 `gate_research.py`, `capacity_envelope.py` (verbatim) | 1440–1881 | full; `research_model.py` **described** (it parses the protected exam corpus) |
| `background/appendix-b17-c-prototypes.md` | Part 17 `prototype.html` (v0.2), Appendix C prototype v0.3 | 1882–1938, 2117–2205 | **described** (HTML carries Hebrew UI strings); screen ids, theme tokens and known gaps recorded |
| `background/18-legacy-feasibility-v01.md` | Part 18 `LEGACY_FEASIBILITY_0.1.md`, F01–F18, S1–S21, merge SHA-256 table | 1939–2116 | condensed (tables and sources full) |
| `background/D-first-independent-review-v05.md` | Appendix D, first independent review: A01–A22, X01–X15, G0–G6, S01–S69 | 2206–2675 | condensed (all ids, tables and sources kept) |
| `background/E-response-to-second-review-v010.md` | Appendix E, response to the second review | 2676–2776 | full |
| `background/F-second-independent-review-v09.md` | Appendix F, second independent review: B01–B14, X2-01–09, AT2-01–10, sources | 2777–3102 | condensed (all ids, tables and sources kept) |

## Material deliberately not copied

| Material | Why | Where it is described |
|---|---|---|
| Prototype HTML v0.2 and v0.3 | full of Hebrew UI strings; the repository allows Hebrew only in locale files | `background/appendix-b17-c-prototypes.md` |
| `research_model.py` corpus parser | reads the protected NITE practice-exam archive; the spec itself forbids running it | `background/11-16-research-data-and-code-v05.md` |
| NITE exam questions, transcripts, keys | protected; never copied anywhere | — |

## Id index (where to find each id family)

| Ids | English part |
|---|---|
| Q01–Q06 | `background/09-10-…` §9.2; active use in parts 03, 05, 08 |
| Q07–Q14, Q10a/b, Q14a/b | `A-findings-acceptance-decisions.md` decision log; parts 03, 10, 11, 12 |
| START-WINDOW, DRAFT-REOPEN, ACCOUNT-OWNER | `00-authority-and-status.md`, `A-findings-acceptance-decisions.md` |
| UX-APP-01, UX-FINAL, INSTITUTION | parts 06, 07, 14; `13b-…` §13.7 |
| P, D, V, M, G, R, L, W, S, U, T, E, N (112 requirement ids) | `background/02-requirements-matrix-v05.md` |
| A01–A22, X01–X15 | `background/D-…` |
| B01–B14, X2-01–X2-09, AT2-01–AT2-10 | `background/F-…`; handling in `background/E-…` and active parts |
| AUD-T01–T22, DEC-T01–T10 | `A-findings-acceptance-decisions.md` |
| V08-T01–T10 | `13b-verification-dependencies-sources.md` |
| V09-T*, V11-T* | `14-approved-prototype-and-review.md`, `A-findings-acceptance-decisions.md` |
| R01–R42 (risks) | `background/09-10-…` §9.3 (namespace RISK.Rnn; not the R requirement ids) |
| F01–F18 | `background/18-legacy-feasibility-v01.md` |
| G0–G6 (gates) | `background/05-06-…`, `background/D-…` §13 |

## Repository decisions

Product and technical choices the spec left open are decided in `docs/decisions.md`
(DEC-nn). Those decisions do not edit the translated parts; where a translated part says
something is open, `docs/decisions.md` records how this repository closes it.

## Amendments after translation

- DEC-29 (2026-12-10): content QA by harness coder and independent reviewer agents;
  amendment notes in `00-authority-and-status.md`, `04-content-and-quality.md`,
  `13-content-feasibility-plan.md`, `13b-verification-dependencies-sources.md`,
  `A-findings-acceptance-decisions.md`.
