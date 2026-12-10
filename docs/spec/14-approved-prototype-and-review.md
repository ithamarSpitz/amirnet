# 14 — Approved prototype and preparation for the second independent review (0.9)

Source: SPEC v0.11 §14, §14.1–§14.6.

## §14.1 Validity and limits of the approval

**A/UX-APP-01:** mock-ups must be code-based. On 7 Dec 2026, after presenting
`amirnet_prototype_v3.html` and pointing to the adventure screens and system states, the
answer was "approved to continue". Conservative reading: an approved design baseline
for further specification, including the Switzerland sample and the journal
structure. No approval is inferred for all future content, country order, defaults,
draft-merge behaviour or infrastructure. Do not replace this approval with static
images; the HTML/CSS/JS code in Appendix C is the exact source of the demo. Realistic
photos inside the interface are required per §1, subject to licensing; the temporary
illustration is not a substitute. Do not enter personal details or a real essay in the
demo, which is not encrypted.

> Repository note: Appendix C (the prototype HTML) is not copied into this repository
> because its UI strings are Hebrew. It stays in the external source file and is
> described in `background/appendix-c-prototype-v03.md`.

## §14.2 Country sample contract — Switzerland, "The Lost Railway"

| Station | Demo activity | Evidence the product may attribute | Feedback and continuation |
|---|---|---|---|
| 1. First journal page | `remote` in a sentence about a distant village | exposure / recognition in context only | gloss and explanation of distractors; continue to learning senses and independent practice |
| 2. The station notice | understand a reason from a train notice | short reading practice, not full reading proof | show the causal link and the evidence in the text |
| 3. The guide's lesson | `despite` vs `although` | practice after explanation, not unaided evidence | explain noun phrase vs clause; a new exercise later |
| 4. Letter from the village | restate dependence on the train despite cost | equivalence practice, not proof of independent restatement | explanation per distractor, no meaning change |
| 5. The next page | four-task completion screen | no gate evidence from the demo | show delayed checks, skills and writing if required; next country locked |

- The product stores country/scene/task/content-version/opportunity ids, resume point,
  attempts and exposure per §5, §10. **Story progress and knowledge evidence are
  separate.**
- Wrong answer → explanation → repeat or alternative practice; an exposed answer can
  never be new evidence.
- Demo buttons do not imply the plan can be skipped or a test started at any moment.
- The sample has four original questions, not a full country dossier. All countries
  must be prepared in advance per §13. Do not choose order/quantity or add mandatory
  content without a suitable plan.

## §14.3 Coverage of the 18 screens and 14 states — code review

18 screen ids: `home, journey, country, scenarios, word, game, mastery, grammar,
reading, restatement, listening, writing, dictionary, notebook, exam, report, settings,
onboarding`. New since v0.2: `country` and `scenarios`. The system state is a demo
selector, not a mechanism producing a real fault.

| Demo state | Binding contract / test |
|---|---|
| Memory check pending | §5.1–5.3; AUD-T09; next date, allowed work |
| Forgotten word | §5.2; no cancellation of historical eligibility; mandatory review |
| Ambiguous answer | §12; AUD-T03; no automatic approval or failure |
| AI quota exhausted | §3.3, §12; DEC-T04; continue in country, gate locked |
| Delay endangers target | §3.3; DEC-T05; calibrated forecast only |
| Network disconnect | §10.1; DEC-T01; local vs cloud receipt |
| Device conflict | §10.1; DEC-T03; no silent overwrite, candidate choice UX |
| Draft expired | §10.1; DEC-T02; block read and restore |
| Simulation postponed | §3.2, §8; DEC-T04; previous work first |
| Simulation interrupted | §8; AUD-T17; resume without exam-condition classification |
| Fresh inventory shortage | §13; V08-T08; content blocker, not fake evidence |
| Site suspended | §11; AUD-T13; Hebrew admin instructions |
| Exam change | §2.1; AUD-T19; source, approval, applicability and inventory |
| Audio failure | §7; AUD-T17; a technical failure is not a learning difficulty |

## §14.4 Local verification and remaining gaps

- Source review of v0.3 and a JavaScript syntax check with Node (`node --check` on the
  extracted script) were done. A Chromium attempt was blocked with
  `ERR_BLOCKED_BY_ADMINISTRATOR`; no run/visual success recorded. The tests below are
  NOT RUN in the product.
- A17 fixes are visible in code: `onend`, `onerror`, exam save/load, focus and `lang`.
  However `complete()` calls `save()` without checking the return value and shows a
  saved message; `storeMission()` and `essayInput()` do not show save failure. Reset in
  settings deletes `journal-demo-v3` but not `journal-demo-exam-v3`. Report results,
  initial settings, the clock, the plaintext draft in localStorage and free navigation
  are demo only. The states lab is not a version picker, password reset, real player or
  provider connection.
- No code fixes were made to the approved demo; do not change it silently or use it as
  a production base without implementing the contracts.

| Id | Target | Required result (NOT RUN in product) |
|---|---|---|
| V09-T01 | S01, S07, U03 | Four-station route, mistake at station 2, exit and return; resume from the same point without mastery credit or country unlock |
| V09-T02 | S07, N06 | Local/server storage fails, reload before receipt; no false save message; in product, restore only from a confirmed version |
| V09-T03 | L01–L03, U06 | Two playback-failure events, cancel, double end; counter counts only one valid listen; no transcript based on failure |
| V09-T04 | E04–E07 | Simulation at question 2, exit, reload, resume; state saved and readiness disqualified; demo reset also deletes the exam key; in product no reset without permission |
| V09-T05 | U01–U06 | 320/360/1280px, RTL/LTR, zoom, keyboard and TalkBack on a real device; no clipping or focus loss; contrast with a licensed photo |
| V09-T06 | N19, AUD-T17 | All 14 system states shown from real server state, including a correct return transition; no simulated save/suspension shown as verified |
| V09-T07 | N11, W06, DEC-T01–03 | No raw text in product localStorage; key/TTL tested; local failure visible; reconnect does not revive an expired draft |
| V09-T08 | N12, N18, S01–S03 | Full country dossier incl. story, independent exercises, reserves, assets and licences; the four-question sample is not enough; release only when the whole route PASSes |

**0.10 update:** the second reviewer reported running 18 screens and 14 states,
adventure resume and simulation, widths 320/360/1280 without page-level horizontal
scroll; FAIL on false save, double audio end, focus returning to BODY, `lang` of the
writing field, and reset. These are the reviewer's demo evidence only (Appendix F §9),
not product or Android tests. Future demo fix **E:** one-shot playback id, ignore
stale/duplicate events, focus after internal action, `lang=en` on the field, receipt
only after successful save, reset both keys. The approved v0.3 code was not changed; no
design change without a code-based mock-up. Licensed photo, zoom, TalkBack and contrast
still required.

## §14.5 Readiness decision after the second review

The second review is complete. The 22 original and 14 new findings were checked and
their handling is documented in Appendix E. **Isolated feasibility trials with synthetic
or original content may start**, subject to permissions and resources — not full
development. No paid services, no personal data. No protected exam-content analysis
without permission. "Handled in the spec" is not "closed with evidence".

Main blockers:

- (a) full content and licences, country pilot and measured preparation throughput;
- (b) a reliable open-answer checker and the AI budget for a 6-hour day;
- (c) privacy/drafts/TTL and backup RPO ≤ 24h, sync and security;
- (d) push, SMTP, ownership and independent restore;
- (e) the exam profile at the relevant date, exam date, and proven ability to meet the
  latest start date 26 Dec 2026;
- (f) full story, assets, accessibility and device tests.

Do not show PASS for any of them based on the design approval. Before handover for full
implementation: evidence per §9, §13 and Appendix A; if an isolated test cannot run
before implementation, define it as a precondition for the component and release, and
do not hide the blocker.

## §14.6 File identity and traceability

- Source SPEC 0.8 SHA-256: `a28b32405b580d4cd4b3df6a74351f8c0ff2ba3cfdfb10084757d4cb8672b77f`.
- Prototype v0.3 SHA-256: `437190b5f371b2087c34496a8a1e1fc644e828c5b0c16399fc41547f39b3c892`.
- First review report SHA-256: `ba6ae2a31fdc56feb5f363834a912a02c03e94e303d8946650f15d1b8f6d4da1`.
- The 0.5 parts are kept in Appendix B for traceability but are not all byte-identical:
  per reviewer reproduction B13, one blank line before N13 was removed in the
  REQUIREMENTS part; the 112 ids were kept. No identical-hash claim for the embedded
  part. Appendix B was kept in 0.10 as embedded in 0.9. The first report is attached in
  full in Appendix D. Old dates, statuses and Q ids in appendices are historical only.
  Source of truth: §1–14 and Appendix A decisions. 0.9 changes: UX baseline approval
  documented, screen mapping, code review, eight new acceptance scenarios, separation of
  open ids, and fixing the ambiguity of two time fixtures. No change to client
  requirements, no new cloud verification, no product development.
