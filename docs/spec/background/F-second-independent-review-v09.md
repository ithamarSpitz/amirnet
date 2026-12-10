# Background Appendix F — Second independent review of SPEC 0.9 (historical)

Source: SPEC v0.11 Appendix F (lines 2777–3102). **Historical.** Condensed translation;
every finding, test id, edge case and source id is kept. Current decisions are in
Appendix A (`docs/spec/A-findings-acceptance-decisions.md`); the response is in
Appendix E.

Verdict (9 Dec 2026): **isolated feasibility trials may start; full development and
release to the learner are blocked.**

## 1. Executive summary

The biggest risk: the site works as designed and the learner still gets stuck before the
exam — one sense with no fresh questions left, one essay with no reliable rater, or a last
country without enough time to complete its memory windows. Available hours, daily quota
and mean checker accuracy do not answer whether *all* gates on a given route can be
completed in time. Three findings change the work order:

1. **Route feasibility is a calendar-time problem, not just hours.** With 0.9 parameters,
   consecutive countries each with at least one new sense need ≥4 days per country even in
   a perfect scenario; six hours a day do not shorten the wait.
2. **Concrete limit on the draft-storage candidate.** Workers KV rejects a write whose
   expiry is <60 s away; saving a new version 30 s before the original expiry is not
   implementable with that call. A design that saves locally, reports exactly what synced
   and destroys decryptability at the deadline can still be tested. [K1]
3. **Checker approval budget is below what the spec's own separation requires.** Six
   separately approved decision types need ≥1,248 independent decisions even with zero
   errors; 900 samples cannot suffice.

Scope: source file of 2,632 lines, SHA-256
`c6d483ccadf3c31f6b574b6e9b99449e22c37fa9d448c4d40b745ae767ae137e`. Chapters 1–14 and
Appendix A decisions governed interpretation. Evidence labels: documented / run /
calculation / proposal. No cloud account, personal answers or exam corpus used.

## 2. Assessment of the 22 original findings

| Finding, severity | Verdict | What the active version has | Fix or acceptance evidence |
|---|---|---|---|
| A01 rights, critical | sufficiently resolved in spec | §4.1, §4.4, §13.1 explicitly cancel running the exam analyser; structure verifiable from NITE publications | AUD-T01 on an asset with no source and one licensed for another purpose |
| A02 content approval time, critical | needs practical feasibility proof | §13.2–13.5 include rejections and review hours; no measured throughput, editors or delivery date; 1,391 h in the 1,200-entry scenario is for the dictionary alone | V08-T04 and G1; add audio, simulations, story and rework to the critical path |
| A03 rater reliability, critical | partially resolved | §12 separates the residual reaching the model and requires independent judgement; sample size per permission, locked coverage definition and model-change response missing | B03; approve only decision types with a valid, sufficient blind test |
| A04 deletion and draft, critical | needs practical proof | §10.1 separates key, text and feedback; still depends on storage, clock and local save bound | DEC-T01–03, B01/B07; expiry also during power-off, pause and restore |
| A05 competing saves, high | the fix created a new problem | per-version key and conditional pointer swap; a last-minute fix is a new KV write with an unsupported TTL | AUD-T05 and a 59-second test; show cloud-saved only after both parts commit |
| A06 restore, critical | partially resolved | §10.2 defines 24 h and a copy every 12 h; the exposure log may be among the lost data; an old-backup alert does not enforce RPO | B06, DEC-T08; measure loss from an approved event to the last good backup, incl. a day the backup job did not run |
| A07 waiting blocks a day, high | sufficiently resolved in spec | §3.3 and Q10 separate the learner's work from gate verification; DEC-T04 defines the remaining 10 minutes and 5 minutes next day | run with simulation debt, with and without old work; reminder when only a server wait remains |
| A08 AmirNet profile, high | partially resolved | §2.1 accurate for core, branching and duration; listening preparation and software controls not closed; 2027 transition gradual | pin source and effectivity per field; run a full test on both tracks |
| A09 priming before a check, high | partially resolved | §5.4 defines 24/72 anchors, 12 h exposure and server clock; an exposure log missing explanations from another device or a sense shown in feedback may approve an early check; thresholds uncalibrated | AUD-T09 with cross-device and story-task exposure; a due change creates no extra evidence |
| A10 AI queue, high | needs practical proof | §§3.3, 12 reserve quota by reasonable worst cost; if arrival exceeds processing, waiting solves nothing | AUD-T10 with recovery under new job inflow; age of gate-blocking jobs vs exam date |
| A11 grade influence through the model, high | needs practical proof | §12 limits permissions and pins the rubric server-side; schema-valid output can still blame a correct answer | AUD-T11 with blind synthetic samples; a critical explanation error blocks approval |
| A12 forecast and debt, high | partially resolved | debt fix reproduced; no model linking senses, time, inventory, queue and country count | AUD-T12, B02, B04; compute debt and feasibility by the clock every day, incl. absence |
| A13 ownership and independent restore, high | needs a further client decision | §11 and ACCOUNT-OWNER define dependencies; no closed practical ownership or independent drill | decide who holds access, then AUD-T13 with Hebrew-only instructions incl. sender password revocation |
| A14 reminders, medium | needs practical proof | §11 and Q14 decide lateness and no-login days; per-subscription ids can allow a second message after a subscription swap | DEC-T09/10; swap subscription between creation and retry; midnight and Israel DST; delivery to a locked Android |
| A15 opportunity identity, high | partially resolved | §10.1 protects two submissions for the same server id; two requests to open *the same plan slot* can get two server ids | B05; race opportunity creation, submission and decision; one canonical identity per planned slot and allowed attempt |
| A16 transfer, high | sufficiently resolved in spec | §5.4 and AUD-T16 define separate transfer tests | show practice vs transfer, time and denominators in the pilot |
| A17 audio, save, accessibility, medium | partially resolved | §14.4 and Appendix C move counting to `onend` and keep exam state; two end events of the same request counted twice | V09-T02–05, B09; real player and focus loss inside a task |
| A18 traceability, high | partially resolved | 112 distinct base ids in 112 rows; no valid matrix mapping all to result and evidence | import test detecting requirement without test, test without source, local PASS vs product PASS |
| A19 profile effectivity, high | sufficiently resolved in spec | §2.1 keeps consent before content readiness, selects by target date, locks per session | AUD-T19 with target on both sides of effectivity, notice withdrawal and active session |
| A20 denominators and readiness, high | partially resolved | §2.1 requires 6/10 beside 6/6; minimum for a conclusion, unanswered handling and overlapping categories not closed | AUD-T20 and §7 below; show lack of data even when all decisions are correct |
| A21 retrieval vs decision, high | sufficiently resolved in spec | §5.4 separates `submitted_at` from `graded_at`, canonical-order recomputation | AUD-T21 with all return orders; offline-written drafts tested in B08 |
| A22 inventory per branch, high | needs practical proof | §§4.4, 8.2, 13.3 require coverage per position and level and check same-type experimental pairs; no real bank | V08-T05, AUD-T22, B06; phone practice, passage withdrawal and same-type pair in the same week |

## 3. New findings B01–B14

Critical blocks architecture choice or route commitment; high blocks a dependent
component; medium blocks a specific behaviour or screen.

| ID, severity, ref | Evidence and implication | Proposed solution | Acceptance test |
|---|---|---|---|
| B01 critical · §10.1 | absolute expiry per lineage and an immutable key per edit conflict with KV's 60 s minimum expiry; a read at T−1s in AUD-T04 does not test a write | test an alternative vault, or encrypted storage separate from a key allocated once and expiring on time; define last submit; local-only indication is not submit confirmation | writes at T−61, T−60, T−59, T−1 with network delay and retry: no key extension, no false cloud receipt, no loss of an edit confirmed before expiry |
| B02 critical · §§3.3, 5.2, 13.2 | ≥4 days per country when a first new sense is reachable only after the previous one opens; a total-hours ceiling hides a serial critical path | compute earliest start/finish on the manifest dependency graph; add debts, help, waits and rater load separately | with seven new countries and a 27-day window, never declare the route completable even if activity hours fit |
| B03 critical · §12, §13.6 | no experiment document pins which decisions need separate certification; six strata × 208 decisions already exceed 900; dozens of rewordings of one stimulus shrink independent information | pre-register sampling unit, licence strata, abstention test, feedback-error grading, measurement budget and version-rejection rule | gold table per stratum and family; failure in the essay stratum blocks the essay gate even if the overall mean passed |
| B04 high · §13.3 | gate depends on all senses; per-sense exhaustion probability hides country risk: 8 families → ~1.04% per sense but ~61% for ≥1 of 90 senses | calibrate per country and route scenario, evidence type and shared consumption | in a stress simulation every mandatory unit reaches every required evidence; a deliberate retrieval-reserve shortage is detected even with thousands of recognition questions |
| B05 high · §10.1 | a server id per opportunity is not necessarily the id of the planned evidence slot; a constraint including `accepted_attempt` may allow two rows | uniqueness per active slot and one valid outcome per opportunity; a deliberate retry after failure gets a new slot with reason and lineage | two devices request a task simultaneously before receiving an id: one opportunity, no two families consumed, no ban on a legal correction attempt |
| B06 critical · §§4.4, 10.1–10.2 | after restoring an old copy the system may not know which families were sent in the lost 24 h; an unlock in that window may vanish | pre-allocate a bounded documented set outside the loss window, or keep a minimal independent restorable delivery log; compute quarantine reserve; distinguish exceptional loss from forgetting | back up, send a random branch, lose the DB, restore without telling the restore process the branch: no possibly-shown item is used as a fresh measure |
| B07 high · §10.1, §12 | spec requires hash/version without saying over which bytes; a backup with a deterministic hash of a short answer allows guess verification; correction code + unique key + position can reveal it | integrity over a randomly encrypted envelope; combined audit of backup, content keys and feedback; define allowed achievement retention | synthetic one-word and short-sentence answers: after 30 days no copy, key, content fingerprint or feedback field can verify the original text |
| B08 high · §§5.4, 8, 10.1 | a draft can be written before answer exposure or section end and reach the server after; byte arrival time is not independent retrieval time | treat restored edits as a draft; mastery evidence needs a valid online opportunity, clean help history and an enforceable submit time; an interrupted test continues as practice | write offline on Android, open help on desktop, reconnect: draft gets the right indication, no clean evidence and no fake delayed retrieval |
| B09 medium · §14.4, Appendix C | no per-playback id guarantees `onend` counts once; re-render replaces content even on internal actions; the `go` focus fix does not cover selection and feedback | single-use playback id; restore focus to the next element per action; separate replay-before-choice from a difficulty signal | double end, cancel then old end; keyboard read/select keeps focus and logs at most one listen |
| B10 high · §§2.1, 4.4, 13.4 | the profile is locked per session, but an expired licence, item withdrawal or read-aloud fix can damage an approved pack; consent for an earlier version may not cover a plan change | define the link between profile, content, rubric versions and consent scope; urgent withdrawal has priority with a verified fix | a passage withdrawn during a test: section not swapped silently; validity mark and route history kept; adding a skill needs an explicit decision |
| B11 high · §3.3 vs §5.3 | §3.3 forbids new words with debt; the pseudo-code says "no new allocation" then allocates skill work and delayed checks; unclear whether a matured check is a review, new work or an already-allocated duty | define slot types incl. a pre-scheduled check and a lesson with an unallocated word; express the allocation ban in task types | no work from yesterday, an hour of debt, a matured check, ten free minutes: two planners with the same inputs return the same order, reason and debt state |
| B12 high · §§9, 13.5, 14.5 | §9 requires product results; §14.5 refers to some before full implementation; without per-test classification development is either deferred forever or a demo gets PASS | classify each piece of evidence as pre-implementation, component trial, integration or release acceptance; dependency, stop threshold, who may accept | no test whose entry condition requires the product it is meant to allow building; every remaining blocker has an explicit closing stage |
| B13 medium · §14.6 vs Appendix B | claimed the 0.5 parts were kept unchanged; embedded REQUIREMENTS hashes to `be010c96…`; restoring one blank line before N13 reproduces the source hash `5bb5ef1c…` exactly — a documented formatting fix (A18), not lost requirements, but the identity claim is wrong at byte level | publish source-file hash, embedded-content hash and the merge-change list separately | re-extracting each part yields its declared hash under an explicit extraction rule; all 112 ids survive Markdown import |
| B14 high · §§10.1, 11–12 | one account but several authorities: browser, AI checker, reminder sender, restore operator; generic RLS does not decide whether the reminder worker can get a draft key or the judging service can write an achievement | freeze an action × role × data-type matrix; draft-key access needs ownership, validity and opportunity; the judge role proposes; the reminder role sees only day status and delivery target | defensive permission tests with two synthetic identities and legitimate requests from each role; every out-of-scope action rejected, also after restore; no answer bodies or secrets in evidence records |

## 4. Contradictions, gaps and exam fit

**Profile verifiable on 9 Dec 2026.** Six core sections: sentence completion at positions
1, 2, 6 (4 questions / 4 min each); position 3 reading (5 / 15 min); positions 4–5
restatement (3 / 6 min each). Total 23 questions / 39 min reproduced. Then two
experimental sections of 3–7 min each, possibly the same type, or one 12-minute essay.
Question windows 45–53 or 51 min. Small experimental weight; no basis to promise points or
predict exemption. [M1–M3]

**Decidable now.** Both official listening pages allow replays within the section clock
and hiding/showing questions or options. Lecture/conversation questions are written; the
continuation clip has one speaker. The shown writing prompt states 90–120 words, topic
relevance, organisation, vocabulary, grammar, punctuation and capitalisation. Pin separate
fields for replays, time, display mode and rubric. A player error is not a linguistic
response time. If the end-of-clip tone is needed to simulate the section type, treat it as
a functional learning signal within the preference to avoid sound effects. [M4–M6]

**Future change.** Since April 2026 read-aloud of texts and questions is allowed for all
and experimental writing was added. NITE describes gradual addition of listening and
writing from 2027 and speaking later. No basis to activate speaking automatically in
February or March. Freezing the profile needs a re-check for the chosen exam date. [M1–M3]

| Active refs | Gap needing decisive wording | Proposed binding result |
|---|---|---|
| §§2.1, 8.2 | branching by cumulative percentage without an agreed denominator for unanswered items, varying difficulty, minimum sample | profile defines branching and reporting denominators separately, entry level, boundary outcomes and insufficient measurement; e.g. 3 correct, 1 wrong, 2 missing ≠ 75% of six |
| §§3.3, 5.3, 8.1 | interrupted practice is not a readiness measure; if it also does not satisfy the weekly duty, no full rule for a week where the learner practised but cannot sit again | keep practice performance and analysis separate from measurement debt; apply Q06 with a reason why the debt stays, is postponed or skipped, without double-counting minutes |
| §§4.1, 4.2, 5.4 | an unknown word in reading may later appear in the gate; may be explained without adding it to the plan | meaning-exposure event stored separately from word allocation; a gloss creates no mandatory task but prevents using that context as fresh proof |
| §§1, 3.2, 5.3 | the plan shows one remaining time but breaks are estimated separately; cap of six hours after release | define what binds the day budget and what is a displayed estimate; network actions and waiting for a checker consume no learning minutes |
| §§6, 14.2 vs §13.4 | story chapters open by knowledge proof; if a mandatory scene needs content allocated only in the next country, the manifest can be complete in file count yet unsolvable | validate a dependency graph of tasks, assets, permissions and senses; inject one cycle and verify release stops |
| §§3.3, 10, 12 | expiry requires an alternative exercise; on day 31 there is no text to re-check a changed checker or appeal | pin a per-version invalidation policy; with no text and insufficient evidence give an equivalent fresh check while keeping opened achievements; never copy text to ease future checks |

## 5. Completeness of client decisions

| Source decisions | Active location | Review conclusion |
|---|---|---|
| Q01, Q02, Q06 | §§3.2–3.3, 8.1 | previous-work priority, exceeding the hour only on an actual simulation day in the service period, and system decision on double debt kept; Friday in the research code is an assumption and must not become a default |
| Q03 | §5.2 | forgetting before or after transition requires review; valid verification history keeps counting for the gate; a sense never passed, or whose only evidence was withdrawn before the unlock, still blocks; test all three states |
| Q04 | §2 | manual update allowed under conditions; approval, effectivity and content are separate decisions; do not assume the client also monitors notices |
| Q05/Q05a, Q07, Q09, Q13 | §10, Appendix A | 30-day retention, no restore from site backups, draft surviving offline close, 1-day RPO in a rare disaster shown at the right authority; decrypt only on reconnect and exact lineage-start expiry marked as proposals |
| Q10a, Q10b | §3.3 | same-country tasks allowed once the learner finished her part; waiting alone does not raise a risk alert; with no exam date, say the risk cannot be estimated |
| Q11 | §§1, 4.4, 13.4 | all countries, alternatives and inventory ready in advance; a professional pilot is internal measurement, not a shortened route |
| Q12 | §12 | consent in principle to a free qualified person is not approval to transfer work; a specific transfer needs approval, de-identification, availability, quality and same-time deletion |
| Q14a/b | §11 | a no-login day counts by the study calendar; a late message allowed until local midnight, only while the learner's work is incomplete; identify an active target phone |
| UX-APP-01 / Q08 | §§6, 7, 14, Appendix A | journal and progress basis approved after demo v0.3; does not choose the country route, photo assets, fault wording or all-screen colours; future mock-ups stay interactive code |
| teaching and design preferences | §§1, 3–8 | guess before translation, relevant senses, distractor feedback, self-correction, weekly report, friendly teacher, per-country colours, photo plus illustrated guide present; measurable rules for gradual English transition and load adaptation missing |

Recommend one cross-reference index of A decisions (Q01–Q06 live in the body). No
justification found to make 6 families, 24/72 h, FSRS 0.90 or 900 samples client
requirements. 134+ is personal.

## 6. Technical and economic verification

Zero cost is an operating condition; processing fewer items, unbounded delay or losing
writing are not ways to prove free usability.

| Component | Documented fact or assumption | Independent calculation and meaning |
|---|---|---|
| Workers AI | 10,000 neurons/day, reset 00:00 UTC; GPT-OSS-120B $0.35/$0.75 per M input/output tokens; free availability separate from price [C1–C3] | at $0.011 per 1,000 neurons, 2k in + 2k out ≈ 200 neurons → 40 calls/day at 8,000; at 4k out ≈ 336.36 → 23 calls; measuring real output and reasoning is a closing condition |
| Queue and outage | assumption: 60 jobs/day, capacity 40, 72 h outage | 180 accumulated; with 60/day inflow the queue grows by 20/day even after recovery; at 20/day inflow, 9 working days to clear |
| KV | 1,000 writes/day to distinct keys; one write per second per key; expiry ≥60 s ahead [K1–K2] | 6 h at 30 s saves = 720 versions; +60 submits and 30% rewrites = 1,014; at 60 s saves 360+60 → 546; allowed only with local save and matching indication |
| DB size | Supabase Free 500 MB DB, 5 GB egress, no automatic backup [S1] | 1,080 attempts/day × 100 days × 4 KB = 432 MB (scenario only; excludes save, exposure, queue, config records) |
| Backup volume and egress | §10.2 proposes a 12-hour cycle | 62 exports in a 31-day month × 80 MB = 4.96 GB if all counted as egress (≈40 MB left of 5 GB); at 50 MB 3.10 GB; at 200 MB per copy, two copies plus uploading a third = 600 MB peak vs 500 MB Actions storage [S1, G1] |
| Workers and Pages | 100,000 req/day, 10 ms CPU, 128 MB; Pages 20,000 files, 25 MiB/asset, 500 builds/month [C4–C5] | 3,766 × 4 clips = 15,064 files, 4,936 left; country or voice packs possible subject to partial loading; measure p99 |
| Reset, pause, push | Supabase Free includes custom SMTP; default service limited to approved addresses and low rate; project may pause after a week; push TTL [S1–S2, P1] | a dedicated recoverable sender address is another dependency; a provider ack is not display; test sign-in after pause, link scanners, subscription expiry, device swap |
| Keys and privacy | browser storage eviction is best effort; `persist` depends on the browser [P2, C6] | separate the backup-restore account key from the short-lived draft key; restoring the backup key must not revive a draft; check error logs, checker output, backup, password reset, low-storage Android profile |

**Preventing an actual RPO breach.** Backup-age monitoring only reports risk. A 24 h
commitment even when a backup fails needs a predefined alternative verified copy, or
stopping approval of progress the system cannot protect (a service block that needs
explicit design). An alert alone does not close the blocker.

**Economic feasibility.** Free components suitable for trials exist; a free chain covering
ownership, writing, mail, deletion, judging, backup and operations at once is not proven.

## 7. English teaching, memory and reliability of conclusions

Research supports spaced practice in L2 learning (Kim & Webb); NGSL/NAWL pages confirm
2,809 and 957 entries but do not define a learned sense or AmirNet exemption needs; L2
written-feedback literature concerns writing improvement, not the planned checker's error
rate. [L1–L4]

| Skill | Specific teaching risk | Proposed evidence and acceptance |
|---|---|---|
| Vocabulary | on a `decline` card one can infer "the number fell" from the numbers without recognising the verb; or know one sense and confuse it with another | after exposure to all senses, mix contexts incl. a competing sense and ask for recall without options; count only what was measured per sense; check whether the collocation itself reveals the key |
| Grammar | success right after a despite/although explanation may come from the lesson title | mixed item without a title and use after a gap; feedback separates syntax errors from valid stylistic choices |
| Reading | five answers on one passage are not five independent pieces of evidence; a familiar story text gives prior-knowledge advantage | results per passage and family; tag familiar topic, opened gloss and read-aloud; measure time and accuracy on a fresh academic text separately |
| Restatement | synonym swaps can leave a fluent sentence that changed quantity or negation | original pair tests with/without a relation change, unexpected valid alternatives, feedback on the lost relation; separate equivalence recognition from production |
| Listening | two listens may be a reasonable exam strategy; opening the transcript just by listen count may classify success as difficulty | in learning, base help on attempt/request/a defined calibrated signal; in the exam follow official audio rules without a learning transcript |
| Writing | re-editing the same essay after all errors were shown is not transfer; feedback calling a valid answer "wrong" teaches a false rule even if the gate decision is right | sentence/paragraph/essay rubrics, sample Hebrew feedback, prove use in a new independent task; long-term tracking on categories that do not reproduce text |

**Reporting unit.** Of 10 opportunities: 6 independent correct, 2 uncertain, 1 aided, 1
unanswered → show 6 independent correct of 10, and 6 of 6 among independent decisions.
"Exposed" and "aided" may overlap: one primary counter per opportunity plus flags that do
not necessarily sum to 10. Zero opportunities = no measurement. Record freshness of item,
passage, voice and explanation separately.

**Calibrating teaching.** 12/24/72 h windows, two checks, 4/5 and 90% retention are design
choices. In the pilot pre-register an extra delayed check on a sample of senses; report
forgetting, dropout, activity duration and transfer. With a single learner, personal
progress can be measured; there is not enough real data to calibrate exemption
probability.

## 8. Algorithms, simulations and calculations

| Extracted data | Run and comparison | What it establishes |
|---|---|---|
| Part 11 capacity_scenarios | all fields in all 24 rows match | the code reproduces its own assumptions |
| Part 12 gate_comparison | all 36 rows match | e.g. to 31 Mar, 60 words, intermediate: verified median 113.5 under the simultaneous gate vs 323.5 under the historical gate — a model difference, not a learner effect |
| Part 13 capacity_envelope | all 162 rows match | minute envelope; old data include the exam day, already corrected in the active spec |
| Line 560 fix on a research copy | final debt changed in 54 of 720 combinations, max gap 62; peak debt changed in 2, verified in 0 | the debt-measurement bug independently reproduced; old columns are not a basis for new forecasts |
| Part 10 exam_audit | 23 section rows; the reader was run only on an original substitute | defaults of 12 minutes and one task can make a format error look like a valid section; a future parser must return unknown and a validation error |
| §§13.2–13.3 | 12 hour estimates, 12 sensitivity probabilities and section-bank sizes recomputed | match the shown rounding; e.g. W=600 → C=6,353 and 695.3 h at 6 min; W=3,766 → C=39,876 and 4,364.2 h |

Historical integrity: of 17 source parts 02–18, 16 reproduced their source hash after
extraction with the right line endings; part 02 has the spacing change of B13.

Why results are not a forecast: the models aggregate senses into one "word", draw success
at a fixed probability, subtract a fixed Friday and skip absence days; no family coverage
by type, contamination, old work, simulation postponement, rater queue, fault, story task
or speaking flow.

**Learner time.** If a full product were available on 9 Dec: at most 54 h to end of
January, 216 h to a morning exam on 28 Feb, 402 h to 31 Mar; starting 1 Feb leaves 162 or
348 h. None of these dates is attributed to the client.

**Gate time.** If a new mandatory sense is available only after its country opens, an
early PASS is possible only after 24+72 = 96 h; seven such countries need ≥28 days.
Prior diagnostic evidence recognised by the spec should be used per sense instead of
multiplying blindly.

**Reserve consumption risk** (60-word example country × 1.5 senses = 90 senses; four
successes required; independent success probability 0.8; one family consumed per attempt;
q = probability of not reaching four successes; risk ≥1 stuck = `1−(1−q)^90`):

| Families per sense | Risk per sense | Risk for a 90-sense country |
|---:|---:|---:|
| 6 | 9.888% | 99.991% |
| 8 | 1.041% | 61.00% |
| 10 | 0.0864% | 7.49% |
| 12 | 0.00622% | 0.56% |

Do not adopt 12 families as a binding fix from this table; measure the consumption
distribution and check completion at gate and route level.

**Author time.** 1,200-entry scenario: 1,390.6 person-hours for words alone; at 16
person-hours per working day ≥87 working days, at 32 ≥44. From 9 Dec to the evening of
28 Feb there are 81 calendar days; even 16 h on each gives 1,296 h — less than the scenario,
before any learning hour. A conditional rejection of that assumption set, not proof of
impossibility for every route size.

**Exam bank.** For B versions per position and difficulty: core needs `(4+3×19)B = 61B`
questions and 3B reading passages; two experimental positions of each of four types give
34B questions, 14B audio clips and B writing tasks. At B=20: 1,220 core questions, 60
passages, 680 experimental questions, 280 recordings, 20 writing tasks. Check the bank by
deliverable branches, shared material, withdrawal and post-restore quarantine.

**AI reliability as a decision protocol.**
1. Before sampling: pin rubric and version per translation direction, restatement,
   sentence, paragraph, essay; state which are separate gate permissions; pin local
   filter, provider, model id, parameters, instructions, abstention policy and release
   rule; split by task family before generating variants; blind both judges to checker
   output.
2. Denominators: false accept on truly wrong decided answers, false reject on truly
   correct decided answers, coverage per truth group; publish separately what raters
   could not decide, input not allowed to be sent, and end-to-end coverage.
3. Power: with zero errors the one-sided 95% binomial bound is `1−0.05^(1/n)`: n=149 →
   1.9905%, n=59 → 4.9508%; six independent strata need 6×(149+59) = 1,248 decisions at
   least, ≈1,387 inputs at uniform 90% coverage; joint confidence needs multiple-comparison
   handling; never inflate n by double-judging the same item.
4. Duration: 900 × 200 = 180,000 neurons ≥ 23 days of 8,000; 1,248 calls ≥ 32 days before
   retries; two 3-minute reviews of 1,248 samples = 124.8 person-hours.
5. Usable quality: pre-define how wrong Hebrew feedback, per-dimension agreement, gate
   consistency, tail latency, difficulty levels and repeated family errors are measured;
   synthetic regression tests on provider version changes; keep a fresh held-out set; no
   retention of real answers for retraining.

## 9. Practical check of prototype v0.3

Appendix C HTML SHA-256 `437190b5f371b2087c34496a8a1e1fc644e828c5b0c16399fc41547f39b3c892`;
run headless in a Chromium-family engine and separately in Node with storage/audio mocks.
Not a client aesthetic judgement, physical device result or WCAG compliance.

| Check | Observed | Implication |
|---|---|---|
| 18 screens, 14 demo states | all render functions ran; all 14 states selected | demo view coverage; loading "paused" is not a provider restore |
| four stations, error at the second, refresh and continue | station 2 state, wrong choice and checked mark survived refresh; after fixing and completing, the next-country lock message appeared | PASS in demo; question freshness and server gate authority untested |
| simulation, question 2, pause and refresh | index=1, first answer, paused=true, interrupted=true loaded | improvement over 0.2; a 3-minute local clock is not exam-time enforcement |
| storage failure | when the local write threw, `complete` still showed "task saved in the demo" | FAIL for reliable save reporting |
| player error and end | two error events left the counter at 0; two end calls for the same request raised it to 2 | deliberately exercises the V09-T03 double-event case |
| focus and language | after choosing in the story station, `activeElement` returned to BODY; the English essay field's nearest `lang` ancestor was `he` | `go` handles screen changes only; fix language and focus on in-screen changes; test with TalkBack |
| page width | at 320, 360 and 1,280 CSS px no `scrollWidth` larger than the page on all 18 screens | limited PASS for document-level horizontal scroll |
| demo reset | reset removes only the journal key; simulation data kept in a separate key | known reset fault in 0.9; do not import the reset mechanism or plaintext storage into the product |

Photo, guide, colour and journal preferences remain the design basis; G4 must place a real
licensed photo inside a code screen and test contrast, image failure, zoom, reading
direction and touch.

## 10. Combined edge cases X2-01–X2-09

| ID | Initial state and event | Required result |
|---|---|---|
| X2-01 | disconnect and edit at T−59s, another device submits a version, connection returns at T+1s | no TTL extension or text exposure after expiry; no promise the local edit was submitted; replacement duty kept without learning failure |
| X2-02 | drafts on two devices; password change and access revoked on one while offline | normal close keeps ciphertext; decryption on reconnect requires an authorised identity and the original expiry |
| X2-03 | last verification for a sense and item withdrawal at the same moment while the next country is shown on a second device | unambiguous transaction order; an approved unlock stays; earlier-withdrawn evidence does not count; both devices get the same canonical state |
| X2-04 | simulation day, previous work with 5 min left, a waiting exercise becomes a replacement needing action mid-day | answered tasks and used time kept; replacement duty marked by age and reason without invalidating a started test due to a queue change |
| X2-05 | a model error detected after TTL on two essays that verified different gates | decisions traceable by rubric and model version; mark need for correction and set a new task without restoring text |
| X2-06 | old backup restored after a hard section was sent, then exam profile changed before restart | a possibly-sent family stays quarantined under the new profile; the old result is not shown as readiness for the new version |
| X2-07 | reminder at 23:59, subscription swapped on the same device, completion before reconnecting the next day | no new message about yesterday; no desktop subscription receives it; a replacement subscription does not allow another send the same day |
| X2-08 | the learner practises all allowed material while waiting, then the recording saved for a gate check breaks | optional practice does not burn proof reserves; with no verified alternative of the same evidence type, an inventory blocker is logged that is not charged to her |
| X2-09 | a full study day on Israel's DST change, with a due at 24 h, UTC midnight and an open exam section | section and maturation measured in elapsed time, plan day by Israel time, provider quota by UTC; no shared reset of the three |

## 11. Missing or insufficient acceptance tests

Each run stores spec and content version, synthetic input, clock, expected, observed, owner
and evidence. A provider-blocked test is BLOCKED; a different result is FAIL.

| Test | Acceptance condition |
|---|---|
| AT2-01 draft life | run X2-01 and the parallel pre-expiry scenario; on return keep exactly the letters confirmed locally or report conflict/expiry precisely; Android and desktop incl. fast close and low storage |
| AT2-02 restore and destruction | after restoring two backups taken at different times, a short synthetic text cannot be displayed or verified from site data; receipts, historical eligibility and minimal feedback stay valid |
| AT2-03 freshness after disaster | the restore process gets only data it would really have; a set hidden from the checker marks what was delivered in the loss window; its intersection with readiness items marked fresh is empty |
| AT2-04 shared budget | a synthetic 6-hour day with two edits, retries, long writing, an account near quota and a parallel backup; report DB/KV/egress/CPU peaks, queue age, loss and whether any paid path activates |
| AT2-05 queue entry | a gate task arrives after 60 ordinary jobs; measure time to decision before and after reset; priority neither starves old jobs nor bypasses quota or uncertainty |
| AT2-06 manifest and graph | in the last country inject separately a dependency cycle, an identical family under another name, a missing audio file, a missing usage right and a withdrawn rubric version; each stops the release with an identified reason |
| AT2-07 version change | the same event series before a rubric change, after it and after rollback; an existing measure stays tied to its version; new harm gets handled; no opened achievement is harmed |
| AT2-08 measurement power | a blind test compares independent human truth with the whole pipeline and the residual; each stratum shows correctness, errors, abstention, confidence bound and feedback validity; no combined coverage hides an essay without PASS |
| AT2-09 usability | at phone size, enlarged text, keyboard and TalkBack, a person goes from an error message to the exact draft or exercise, knows what was saved and finishes the task without focus loss or answer exposure |
| AT2-10 traceability pack | the 112 base ids import with added Q/UX requirements; every active requirement has source, truth version, positive test, negative test where relevant and an authority; the gap report includes not-yet-run tests |

Traceability gap example: V08-T09 is labelled V01–V08, but checking two senses of `decline`
does not verify word associations (V06), personal dictionary display (V08) or gradual
English transition (V04). V09-T06 requires "real server state" for all 14 states, but
player failure, device disconnect and local save must also be tested with no server
update. Define the authority source per state before writing the test.

## 12. Recommended alternatives to test

| Component | Free alternative to trial | Selection condition and rejection reason |
|---|---|---|
| draft vault | encrypted versions in a consistent store such as SQLite-backed Durable Objects on Workers Free, with a separate key service and a hard destruction time | Free docs support a trial only; check restore history, key location, permissions, multi-device and quotas; key and text in the same restorable path rejects the design [C7] |
| sync | keep Supabase as source of truth with atomic receipts, limit upload frequency, encrypt each completed edit locally | fewer KV writes at the cost of cross-device lag; needs B01; show "saved on device" and "available on the other device" separately |
| backup | periodic full logical export with incremental event backups in between, outside the project, encrypted, excluding text and draft keys | test chain restore with a missing link, copy age, rotation peak and egress; never claim a valid backup that cannot restore to a clean DB |
| writing and evaluation | deterministic checks for closed answers/valid keys; an open checker only where reliability passed; a free human rater per Q12 or an alternative checker only after validation | a spelling score is not certification to judge essays; no work sent on consent in principle; with no valid equivalent route the gate stays blocked |
| audio and content | pre-generate original audio in voices whose licence was checked, attach transcript and source version, pack per country or chapter | check pace, natural speech, stress, seek and accent differences on the phone model; the Piper engine licence grants no right to every voice [L5] |
| planning and readiness | before personal calibration show an hours envelope and critical path from a task graph with "not yet measured"; separate original items for practice, transfer and simulation | no translation to 134 or personal prediction without external calibration data; the whole route passes QA before use even if only part is open to the learner by gate |

## 13. Questions requiring a client decision (historical; decided in 0.11 or by docs/decisions.md)

1. **Start window** — latest date at which starting the *full route* is still useful.
2. **Reopening without network** — after offline writing and closing the site, may the text
   stay encrypted and reopen on reconnect? (Decided in 0.11 as DRAFT-REOPEN.)
3. **Operational ownership** — who holds provider accounts, sender mailbox, backup access
   and admin recovery? (Division of responsibility only; no passwords in the spec.)
4. **Final route and story** — which country order, story and assets after complete,
   measurable alternatives are shown; Switzerland as the design basis stays approved.
5. **Target institution** — only if an institutional determination is needed.

Sample size, DB states, item counts and quota reserve are professional decisions. If
measurement shows the approved route does not fit the window, return the quantitative
impact and date or scope options to the client. Current decision: full route in advance
with full mastery gates.

## 14. Blockers and measurable closing conditions

| Blocker | Owner | Closing evidence |
|---|---|---|
| content and preparation time | English editor and bilingual editor with the specifier | a full pilot country from source to QA, minute log per action and type, rejections and licences; work forecast by available people and dependencies closed before the start window; real inventory of all countries checked before release |
| learning time and inventory | pedagogical specifier and algorithm owner | dependency graph, route size and conditional window; inventory per gate by type; the model shows impossible results when time is short; no unreachable mandatory unit in the approved scenario |
| open checker | assessment expert and two raters | locked rubrics, blind test, pre-set coverage/error thresholds, separate result per permission and load day; failure in a gate-blocking stratum requires a proven alternative |
| privacy and storage | security and data owner | AT2-01–03, list of all copies and keys, expiry check with pause and restore, both controlled clock and provider configuration, synthetic data; provider minimum TTL checked separately from lineage age |
| zero-cost operations | account owner and operations owner | real Free configuration, action rejected on overage, combined peak day, a good backup ≤24 h old even in a planned fault scenario, defined and measured RTO, email reset and a Hebrew guide the owner completed |
| exam, device and accessibility | specifier, content checker and QA | dated profile, two simulation tracks, two profile versions and session validity, Android and desktop with licensed images and voices, real reminder and a solution with no reception |
| authority and decisions | client and product manager | start window, ownership and final route/asset approval; offline draft reopening decided if it changes architecture; do not re-ask for consent to closed principles |

## 15. Fix plan by priority

1. **P0 before committing to a schedule** — pin a candidate window, measure available
   editing resources, plan a representative country with all assessment types; compute
   preparation hours, learner calendar time and the critical path per scope option; if the
   possible usage date is already too late, record a blocker before writing dependent
   components.
2. **P0 before choosing a vault or rater** — decide the decryption requirement and plan
   B01/B06/B07 trials; in parallel plan the gold set, sample and resources per permission;
   both can start on synthetic content.
3. **P1 before freezing data contracts and planning** — define slot identity, version
   choice, consent locking, exposures, the three clocks and decision authority; publish
   outcome tables for B05/B08/B10/B11.
4. **P1 before full development** — measure a full country's throughput, a rater with the
   relevant permission, free-provider load and recovery; an acceptance condition with no
   measurement infrastructure is not PASS.
5. **P2 towards release** — finish all content, long tests, exam validity, accessibility,
   Android, reason for every lock and continuity after pause; link document/requirement/
   test/evidence in a frozen version; first release conditional on covering the whole
   route.

## 16. Sources (checked 9 Dec 2026)

The ILTA page cited in 0.9 returned an access error and was not used.

| ID | What was checked | Source |
|---|---|---|
| M1 | structure, experimental weight, positions and times | https://www.nite.org.il/other-tests/amirnet/tips/ |
| M2 | gradual change in 2027, breaks and reporting | https://www.nite.org.il/other-tests/amirnet/faq/ |
| M3 | read-aloud and experimental writing from April 2026 | https://www.nite.org.il/news/notice-260326/ |
| M4 | listening time management, written questions and hiding them | https://www.nite.org.il/other-tests/amirnet/practice-test/lecture-conversation-and-questions/ |
| M5 | replays, single speaker, hiding options | https://www.nite.org.il/other-tests/amirnet/practice-test/listening-text-continuation/ |
| M6 | writing instructions and sample length | https://www.nite.org.il/other-tests/amirnet/practice-test/writing-task-verbal-prompt/ |
| M7 | usage permission request route | https://www.nite.org.il/using-practice-tests/ |
| K1 | 60-second minimum for absolute and relative expiry; write visibility | https://developers.cloudflare.com/kv/api/write-key-value-pairs/ |
| K2 | daily write quota and per-key rate | https://developers.cloudflare.com/kv/platform/limits/ |
| C1 | Workers AI pricing and quota | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| C2 | price per input/output unit | https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/ |
| C3 | model access changes separately from account quota | https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/ · https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/ |
| C4 | Worker CPU, requests and resources | https://developers.cloudflare.com/workers/platform/limits/ |
| C5 | build and file limits | https://developers.cloudflare.com/pages/platform/limits/ |
| C6 | content processing terms | https://developers.cloudflare.com/workers-ai/platform/data-usage/ |
| C7 | transactional storage alternative on Free | https://developers.cloudflare.com/durable-objects/platform/pricing/ |
| S1–S2 | DB, backups, pause and SMTP | https://supabase.com/pricing · https://supabase.com/docs/guides/auth/auth-smtp |
| G1 | included storage and resources | https://docs.github.com/en/billing/reference/product-usage-included |
| P1 | push message lifetime | https://www.rfc-editor.org/rfc/rfc8030 |
| P2 | persistent storage and browser eviction | https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria |
| L1 | spacing in L2 learning | https://doi.org/10.1111/lang.12479 |
| L2 | lists, units and coverage | https://www.newgeneralservicelist.com/new-general-service-list · https://www.newgeneralservicelist.com/new-academic-word-list |
| L3 | writing accuracy after corrective feedback (2026 volume) | https://eric.ed.gov/?id=EJ1500301 |
| L4 | feedback effectiveness and learner groups | https://doi.org/10.1016/j.learninstruc.2024.101961 |
| L5 | voice rights separate from the engine licence | https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md |
| U1 | accessibility standard for target tests | https://www.w3.org/TR/WCAG22/ |

## 17. Readiness decision

| Stage | Decision | Transition condition |
|---|---|---|
| independent review | **ready; done** | active spec, demo and earlier findings identifiable enough to review and partly reproduce |
| feasibility trials | **ready in a defined scope** | synthetic content pilot, gold planning, vault tests, gate graph and load may start; trials needing a client-owned account or another person depend on real availability and permission |
| full development | **blocked** | a feasible route and window, measured preparation pace, a reliable free way to check every gate task, and a proven save/expiry/restore contract; product decisions that change architecture must close |
| release for use | **blocked** | in addition: proven readiness of all countries, assets and licences, a real device, independent restore and fit to the exam at the relevant date |

Evidence that would change the development decision: **one representative route passing in
full** through creation, QA, scheduled learning, writing, expiry and restore, plus a
measured calculation showing the rest can be delivered in time. Evidence that would change
the release decision: completion of **the whole approved route** and real product testing.
These are two different milestones.
