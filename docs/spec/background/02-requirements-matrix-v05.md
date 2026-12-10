# Background part 02 — Requirements matrix and acceptance criteria (v0.5)

Source: SPEC v0.11 Appendix B preamble and Part 02 (`REQUIREMENTS.md`, v0.5).
**Background only — not an independent source of truth** (see part 00). Where this
table differs from the active parts (00–14, A, G), the active parts win. Translated in
full because the requirement ids (P/D/V/M/G/R/L/W/S/U/T/E/N) are referenced throughout.

Appendix B preamble: all parts below are historical. Do not use an old Q or E status to
override decisions or fixes in the active chapters. In particular the exam data and
research code are historical traces only; never run an analyser on NITE material or
distribute it without permission, and do not rely on old debt columns. The exam text
corpus is not included. Do not run the HTML as proof that a product exists.

Legend: A = client decision; E = professional design proposal; B = blocker; Q = open
decision; D = official documentation. Every test listed here has **not** been run on a
real product. "Location" refers to v0.5 document names (SPEC, OPS, RESEARCH,
CONTENT_QA, VALIDATION_PROTOCOL, LEARNING_PROTOCOL, STORY_AND_UX).

| ID | Status | Requirement | Acceptance scenario and expected result | Location |
|---|---|---|---|---|
| P01 | A | One user only | Try public signup and access from another user; rejected | SPEC 1, OPS 4 |
| P02 | A | Desktop and Android, internet required | Real device, disconnect midway; no offline learning, the draft is kept for recovery | SPEC 1,7 |
| P03 | A | Home-screen install possible | Install PWA on Android, opens correctly | OPS 4 |
| P04 | A | Zero cost, no trials, no always-on home computer | All services free, overage does not charge, site works with the home computer off | OPS 2 |
| P05 | A | Email and password, email-only recovery | Forgot password, link arrives, single use and expiry, sign-in with existing history | OPS 4 |
| P06 | A | Independent reactivation after suspension | When the DB is unavailable, show a Hebrew explanation and link; the site owner reactivates via dashboard | OPS 4 |
| P07 | A | Exemption target 134+; flexible date | Unknown date does not invent a date; once set, forecast updates without promising a score | SPEC 1,8 |
| P08 | A | All exam skills at the exam date | Profile sets mandatory skills; a skill added → content and gate checked | SPEC 2 |
| P09 | A | Exam change only with approval | Official notice, source and impact; rejection does not replace the plan; approval does not delete achievements | SPEC 2 |
| D01 | A | Diagnosis combines exam items and games | Both types, results report and difficulty assessment | SPEC 3 |
| D02 | A | Diagnosis over days; story after initial diagnosis | The journal may start before delayed checks; checks are not skipped | SPEC 3 |
| D03 | A | Known words get delayed checks before skipping | A correct diagnosis answer does not give verified; check after time | SPEC 3,5 |
| D04 | A | Diagnosis report, plan and forecast | Skill level not measured → marked missing; no invented score | SPEC 3 |
| V01 | A | Meaning attempt before exposure | See context/image; glosses appear only after an attempt | SPEC 4 |
| V02 | A | All relevant senses of every word | A multi-sense record opens on exposure; gate blocked if a mandatory sense is unchecked | SPEC 4,5 |
| V03 | A | Translation, pronunciation, examples, synonyms and antonyms where fitting | Complete item with correct Hebrew; no invented antonym | SPEC 4 |
| V04 | A | Gradual move to less Hebrew | Language level changes by results; no abrupt change without evidence | SPEC 4,7 |
| V05 | A | Varied practice methods, the system chooses | A stubborn exercise gets a different method; no manual choice needed | SPEC 5 |
| V06 | A | Associations offered by the site | A ready association appears; no mandatory field to create a personal one | SPEC 4 |
| V07 | A | Spelling by importance and requirements | A word not needing spelling is not locked by a needless task; word formation requires spelling | SPEC 4 |
| V08 | A | Personal dictionary with all learned words and state | Search English/Hebrew, senses, status, audio; no new allocation from the dictionary | SPEC 4,7 |
| M01 | A | A correct answer is not enough; a guess is not mastery | correct + guess/uncertain → no verifying evidence | SPEC 5 |
| M02 | A | Confidence only in diagnosis and mastery checks | A regular game does not ask; a check asks before revealing the solution | SPEC 5 |
| M03 | A | Recall and comprehension in a new context without aid | Hint/translation/transcript or a repeated question create no evidence | SPEC 5 |
| M04 | A | Delayed checks before passing | Local clock change / multiple attempts the same day do not bypass the server date | SPEC 5 |
| M05 | A | Forgetting returns to mandatory without locking a past achievement | Failure after passing → relearning; previous country stays open | SPEC 5 |
| M06 | A | Pass only after all mandatory words and skills | Missing sense/rule/check/task → locked with reason shown | SPEC 5 |
| M07 | A | Delayed waiting allows more material in the same country | Extra exercises planned; other country locked | SPEC 5 |
| M08 | E | FSRS separate from mastery; versioned parameters | A repeated result does not reset due or change evidence; state + version test | SPEC 5 |
| M09 | E | Skill thresholds and 24/72h are candidates | Capacity check and expert review; not marked as a proven parameter | SPEC 5, RESEARCH |
| M10 | A | Every word passed all mandatory checks at least once; forgetting before the gate does not block | A word verified and then forgotten does not block if all others are verified and all conditions hold; mandatory correction kept; an unverified word or disqualified evidence still blocks | SPEC 5.2 |
| G01 | A | Short rule explanation, then practice | Expansion on difficulty, not always a long lesson | SPEC 4 |
| G02 | A | Structured lesson and practice within the story | The rule appears in both; a new example | SPEC 4 |
| G03 | A | Mastery by application in varied situations | No need to recite a rule; an item with a hint is not enough | SPEC 4,5 |
| G04 | A | Full personal notebook | Rule, example, status and repeat practice | SPEC 4,7 |
| G05 | A | Handling recurring mistakes | Change the lesson/practice mix by error type | SPEC 4 |
| R01 | A | Comprehension attempt from context before translation | Click a word, attempt, targeted gloss | SPEC 4 |
| R02 | A | No full translation | No translate-all button; only the passage she struggled with | SPEC 4 |
| R03 | A | Personal level and occasional challenge | Difficulty rises by performance, not age/date alone | SPEC 4 |
| R04 | A | Varied story and academic texts | Manifest includes both types, no dependence on prior knowledge | SPEC 4 |
| R05 | A | Feedback for every distractor | An error shows why each option is right/wrong, tied to text evidence | SPEC 4 |
| R06 | A | An incidental word is not allocated automatically | Exposing a word outside the plan does not change the mandatory word list | SPEC 4 |
| R07 | A | Restatement: MCQ, breakdown, independent writing | All three types in the pool; meaning comparison, not spelling only | SPEC 4 |
| R08 | A | Time measurement and gradual limits | Starts with measurement, adjusts pressure by accuracy; no blind push for speed | SPEC 4 |
| L01 | A | Unlimited listening in learning | Replay, no penalty for listening itself in learning | SPEC 4 |
| L02 | A | Transcript only on difficulty | No transcript before difficulty; after exposure no listening evidence | SPEC 4 |
| L03 | A | Varied clear accents | Several tested voices, pronunciation in context, per-item licence | SPEC 4, OPS 2 |
| W01 | A | Writing sentences → paragraphs → essays | Adapted stages and practice, not a full essay as the default start | SPEC 4 |
| W02 | A | Explain mistakes, self-correction, model | A reasoned error is shown; correction attempt before the model | SPEC 4 |
| W03 | A | Combine code and free AI | Spelling/length locally; open checking only if reliable; missing quota does not charge | OPS 2,3 |
| W04 | A | Quota exhausted: basic feedback + delayed check | 429 → save, queue, no false error | OPS 3 |
| W05 | A | Uncertainty → reliable equivalent alternative | The alternative exercise measures the same ability; no MCQ instead of writing | OPS 3 |
| W06 | A | Free answers sent without identifying details | Inspect payload, PII detection, no logs; do not send when filtering is insufficient | OPS 3,4 |
| W07 | B | AI quality proven before use as a gate | Independent benchmark, coverage, FA/FR, CI, rubric; no PASS without gold | OPS 3 |
| S01 | A | Journal around the world, fixed story | Order chosen in advance; no story branches | SPEC 6 |
| S02 | A | A long adventure per country and small tasks | Save between and in the middle of tasks | SPEC 6 |
| S03 | A | Mini-games of variable length by objective | No blanket duration limit; plan fits time | SPEC 6 |
| S04 | A | New chapter after tasks and proof of knowledge | Game done but knowledge missing → chapter stays locked | SPEC 5,6 |
| S05 | A | Story reward only | No coins/ranking/extra prizes | SPEC 6 |
| S06 | A | Change design and tasks without changing an effective method | Two different templates test the same target, differing in context | SPEC 6 |
| S07 | A | Autosave midway | Stop/device switch return to the server-confirmed state | SPEC 6, OPS 1 |
| S08 | A | Returning to unlocked chapters as part of review | Old journal available; practice allocates no new content | SPEC 6 |
| S09 | A | Cultural knowledge only if it helps English; no logic puzzles | Someone who doesn't know history can solve every task from reading/listening | SPEC 6 |
| S10 | A | Combine real games and exam exercises | Matching/adventure templates and exam items both exist | SPEC 6 |
| U01 | A | Cheerful colours per country | Colour scheme changes with progress; contrast in every scheme | SPEC 7 |
| U02 | A | Realistic photos, illustrated guide | Assets match licence; no landscape illustrations as the final substitute | SPEC 7 |
| U03 | A | Journal, not a map, as the main frame | Chapters accessed as pages; home info like the prototype | SPEC 7 |
| U04 | A | Friendly professional guide, explanation and adaptation only | No free chat / unrelated advice; short daily explanation | SPEC 1,3 |
| U05 | A | No music or effects | All audio is for learning; no automatic background | SPEC 1 |
| U06 | E | Accessibility RTL/LTR, small screen and keyboard | Target WCAG 2.2 AA; usability tests and contrast control | SPEC 7 |
| T01 | A | An hour until end of January, up to six hours after | Local date, planned time adapted; no fixed long plan in advance | SPEC 3 |
| T02 | A | The system chooses exactly what to learn | Sign-in → plan and next activity; no navigation required to choose | SPEC 3,5 |
| T03 | A | After the plan: review only | Attempt to open unallocated new material blocked; existing material available | SPEC 3,5 |
| T04 | A | Absolute priority to yesterday's plan | Previous tasks incl. new words first; then backlog | SPEC 3,5 |
| T05 | A | Stop new allocation until accumulated reviews | Finish yesterday's remainder, due > 0 → no new allocation | SPEC 5 |
| T06 | A | Fatigue question at the start of the day | Report changes units and breaks, not mastery requirements | SPEC 3 |
| T07 | A | Flexible schedule after the service period | Can complete across the day; split adapted to fatigue and performance | SPEC 3 |
| T08 | A | Only remaining time in regular learning | No per-question pressure clock; separate clock in time training and tests | SPEC 3,7 |
| T09 | A | No daily report; detailed weekly report | End of day status only; weekly report and forecast | SPEC 3,8 |
| T10 | A | Gap toward the exam: prioritisation or postponement and consequences | Missing forecast → two options, no automatic date change | SPEC 5 |
| T11 | A | Time difficulty: speed training and simulations | Accuracy/time measures lead to a combined plan | SPEC 4,8 |
| T12 | A | Previous plan comes before the weekly simulation | On the fixed day with the previous plan open, keep the simulation pending and finish the previous first; no test shortening; fixed weekday unchanged | SPEC 3.2 |
| E01 | A | Phone reminder at the chosen time if not completed | Real Android test, a completed plan does not send, duplicates blocked | OPS 4 |
| E02 | A | Fixed simulation day of her choice | Day/time not set silently; changeable in settings | SPEC 3,8 |
| E03 | A | Weekly simulation and error analysis; overrun of an hour in the service period on simulation day only | Test and analysis may exceed an hour on an actual test day; no overrun on a regular day under this rule; postponement documented | SPEC 3.2,8 |
| E04 | A | An interrupted simulation is saved but not counted | pause/resume keeps state and marks readiness invalid | SPEC 8 |
| E05 | A | Desktop only for readiness; phone for practice | Phone simulation / device switch excluded from the measure | SPEC 8 |
| E06 | D/E | Structure and navigation per exam version | Core sections, time, back within section, no carry, automatic close; compare to source | SPEC 2,8 |
| E07 | E | Approximate adaptivity and new content | Section chosen by level and bank; no official-model claim; no exposed reuse | SPEC 8 |
| E08 | A | Estimated score only with reliable calibration | Without calibration no numeric score; measures with denominators | SPEC 8 |
| E09 | A | Combine journey progress and reports | Weekly report with trends and forecast, no unexplained measure | SPEC 8 |
| E10 | A/E | Accumulated simulation debts: decide by progress and time to exam | Two debts and a fresh test needed → plan by evidence and capacity; after test and analysis evaluate extra value; skipped debt is not completed; no double on the same day or bypassing the previous plan; missing exam date creates no invented urgency | SPEC 3.2,8.1 |
| N01 | B | Content QA, keys and licences | Every item has licence, unique key / valid alternatives; missing → build fails | SPEC 4 |
| N02 | B | Reliable audio and packaging within quotas | All voices and pronunciations checked, file within limits, seek works on Android | OPS 2 |
| N03 | B | Zero charge even on overage | Quota exhaustion / API denied trial; never enable Paid; evidence | OPS 2 |
| N04 | B | RLS and secrets | Cross-user attempt, service-key scan, XSS; zero exposures | OPS 4 |
| N05 | B | Restore from backup | Restore in a test environment, count/hash, Auth, settings and progress; RPO/RTO measured | OPS 4 |
| N06 | E | Atomic and idempotent sync | Double click, two devices, refresh; single attempt and one unlock | OPS 1 |
| N07 | E | Server date and time zone | DST, midnight, wrong device clock, section expiry; no duplication or reset | OPS 1 |
| N08 | B | No false errors from faults | AI timeout, missing asset, invalid content, 503; does not lower mastery | OPS 3, SPEC 5 |
| N09 | B | No protected content without permission | Manifest and terms; original questions; practice-exam source not in the bank | SPEC 4, RESEARCH |
| N10 | A | Manual update allowed when automatic monitoring is unreliable or not free | Admin enters an official source and proposed profile; without client approval the plan does not change; new profile needs QA | SPEC 2 |
| N11 | A/E | Results and feedback kept long-term; open-answer text deleted after 30 days | Boundary tests before/at/after `expires_at`; after expiry no access or sending to AI, DB/drafts/queue/cache cleaned, feedback does not reconstruct text; retry does not extend TTL; backup does not return expired text; results kept; an expired pending check is not a learning failure | SPEC 10, OPS 4 |
| N12 | B | No unknown blocker in the approved route | Full manifest, QA dates, capacity checks, content for every mandatory skill | SPEC 9 |
| N13 | B/E | Independent family inventory and licensing | At least 6 candidate families per sense, reserve, QA per item and manifest; exposed families are not new evidence | CONTENT_QA 1–5 |
| N14 | B/E | AI reliability test per family | Independent gold, holdout, CI for FA/FR and coverage by correctness; no unverified alternative model | VALIDATION_PROTOCOL 1–3 |
| N15 | B/Q | Text expiry when the DB is suspended | Check vault TTL, no access after expiry, no raw backups, verify the Q07 distinction and provider policy | VALIDATION_PROTOCOL 4 |
| E11 | D/E | Simulation opens at medium level | For every diagnosis level, first section medium; next by cumulative performance; no NITE-replication claim | SPEC 8.2, R2 |
| N16 | E | Cancelling defective evidence without re-locking | Withdraw, invalidation, FSRS rebuild or correction procedure; eligibility not yet opened is recomputed | LEARNING_PROTOCOL 2–3 |
| N17 | E | Separating technical error from learning failure in planning | blocked/pending with no failure score; previous task kept; equivalent alternative practice | LEARNING_PROTOCOL 4 |
| N18 | B/E | Content inventory check before deployment | Graph check, families, assets, QA, licences, test reserve; missing blocks | CONTENT_QA 3–5 |
| N19 | Q/E | Approved edge screens and story | 14 states shown in a separate prototype and approved, without changing existing requirements | STORY_AND_UX 1–4 |

## Evidence template per test

`requirement_id | test_id | version | test_environment | preconditions | inputs | steps | expected | observed | PASS/FAIL/BLOCKED | evidence_link | tester | date`

Unit, integration, E2E, failure, security, load, content and client usability tests are
separate. A research simulation is not a site acceptance test. A documentation check is
not proof of restore or push. Before product approval every requirement must be linked
to every matching test and every blocking FAIL/BLOCKED closed.
