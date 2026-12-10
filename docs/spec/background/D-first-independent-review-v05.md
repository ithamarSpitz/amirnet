# Background Appendix D — First independent review of v0.5 (historical)

Source: SPEC v0.11 Appendix D (lines 2206–2675). **Historical.** The review concerns v0.5;
its recommendations are not applied automatically; current decisions are in Appendix A
(`docs/spec/A-findings-acceptance-decisions.md`). Condensed translation: every finding id,
table and test id is kept; prose is shortened.

Verdict of the review (7 Dec 2026): **blocked for product development**; fit for isolated
feasibility trials only.

## 1. Executive summary

Handing v0.5 to a developer would push three heavy decisions onto them: what happens when
nobody can check writing, how much draft loss is allowed, how much content can be
committed before the exam. Immediate threats: unproven research permission for the exam
corpus, thousands of human hours in the large-pool scenario, and a gate depending on a
checker with no quality evidence. Two independent proofs are needed: that no money can be
charged, and that mandatory tasks can still be finished in time. 134+ is fine as a
personal target; reaching it via the site by the date is unknown.

Evidence limits: vendor docs, NITE pages and the local research models were checked; the
demo JS ran in Node 24 with mocked DOM (all 16 render functions returned HTML; two audio
clicks without an audio engine revealed the transcript; a test stopped at question 2
returned inactive at index 0 after restart). No learning trial, rater test, account
creation, AI call, live security test or Android test was done.

## 2. Strengths to keep

- M10 separates achievement history from repairing forgotten knowledge.
- W04–W07, N08 give explicit meaning to uncertainty (outage, valid alternative answer,
  defective item → no knowledge decision).
- E04–E08, N13–N16 distinguish aided practice, fresh test, memory forecast and external
  score; versions, exposure families and defective-evidence withdrawal allow audit.
- Time split, fixed story, yesterday-first, separation of cloud cost from authoring labour.

## 3. Blockers to starting development

| Blocker | Decide now | Closing condition |
|---|---|---|
| A01 corpus research permission | base the exam profile on official guidelines | permission for the specific use, or an independent traceable content track |
| A02–A03 inventory and checker | content pilot and rubric sized to available work time | full country pack, fresh tests, raters and a feasible throughput schedule |
| A04–A06 drafts and privacy | decide Q07 and the draft-loss bound | writing, expiry and restore contract that holds during faults |
| A07, A12 planning and exam date | priority order in blocked states | a scheduled route even with debt, AI delay and missing inventory |
| A10, A13–A15 cost and continuity | approve only components tested on a Free account | load day, independent restore and working email with billing blocked |
| A08–A09, A16–A20 evaluation quality and UI | calibrate on original material and measurements | exam profile, evidence rules, UX and reproducible acceptance tests |

## 4. Contradictions and missing decisions

| Refs | Two readings → different behaviour | Needed |
|---|---|---|
| P02/S07 vs N11/N15 | offline draft should survive closing, but a phone off on day 30 cannot run local cleanup | distinguish typed / volatile copy / server-confirmed save; decide what must be recoverable |
| T04/T12 vs N17/W04 | yesterday's work first, but a submitted pending writing should not freeze the plan | define when the learner's part is done, what stays gate-mandatory, what may start |
| P09/N10, §2 vs part 06 approve | one text saves approval and waits for content; another blocks approval without content | store client decision, effective date, content readiness and activation separately |
| E01 vs part 06 §4 | reminder condition vs completion between server check and display | agree on check time, lateness tolerance, fate of an already-sent message |
| M04/M09 | 24 h from first or from later of two initial evidences; exposure in last 12 h defers further | one rule with time examples |
| P02/N11 | a really rewritten version gets a new record, but editing continues to expire at the original time | define document identity and version, incl. a real last-minute edit |
| E10/T02 vs part 03 §5 | "extra value" and "critical debts" do not yield one outcome | decision table, tie case, explanation trace |

300 vs 900 gold checks and simultaneous mastery vs Q03 are documented version differences,
not contradictions.

## 5. Missing or unmeasurable requirements

| Requirements | Missing for an unambiguous PASS | Needed artefact |
|---|---|---|
| V04, R03, R08, L02, T06 | "gradually", "difficulty", "fatigue", "challenge" interpreted differently per activity | decision table: input, proposed threshold, action, exception; measure transfer to a fresh task after help |
| P07, D04, E08–E09 | no minimum evidence for a verbal readiness claim | minimum sets/time/coverage per profile, recency measure, "not yet measured" display |
| N05, N11, S07 | how much draft or progress may be lost after backup | RPO per data type, RTO start event, learner message text |
| M03, M09, N13 | contracts for multi-sense questions, evidence aided by nearby context, same-family item on a second device | matrix goal × aid × validity × FSRS update type |
| W01, W07, N14 | an essay rubric does not fit a single sentence | separate rubrics for the three writing levels, Hebrew/English anchors |
| N12, N18, S01–S03 | no country size, fill rate, owner or inventory date | sample full manifest, person-time price, reorder point, lead time |
| N19, U06, E06 | screen counts do not prove a user can return to a task | measurable usage scripts, keyboard and screen-reader test, error scenario per critical action |

## 6. Detailed findings A01–A22

Each: area | severity | status | location → fix; alternative; acceptance; client approval.

- **A01 Permission to use official material** (content/rights, critical, proven
  documentation gap). NITE allows practice for preparation; copying and research use are
  restricted, with a non-commercial request route. Fix: mark the corpus as needing
  permission per action and recipient; otherwise use official structure guidelines and
  original items; remove running the ZIP analyser from handover conditions. Acceptance:
  an external reviewer can verify every profile rule without receiving any official
  question; every third-party asset has documentation covering storage, processing and
  distribution. [S04]
- **A02 Content approval is the bottleneck** (critical, unverified assumption). Even 60
  words × 1.5 senses = 90 senses, 540 families, 180 contexts; 3 min review per family =
  27 h per country before essays, reading, story and audio; 33,894 families ≈ 1,695 h.
  Fix: one full country pack, schedule writing/edits/production/licensing separately,
  measure valid families per person-hour and rejection rate. Alternative: pre-verified
  packs with short lead time. Acceptance: in the target week every mandatory task is
  completable with QA-passed content even on the most demanding difficulty path; else the
  route is blocked. Approval: yes to change journey scope or delivery mode; never reduce
  knowledge requirements.
- **A03 AI test not representative of what the model will receive** (critical, possible
  risk). Local code takes exact keys, so the AI gets mostly odd/ambiguous answers. Fix:
  lock the local filter before the split; evaluate the whole pipeline and the referred
  subset separately, by task family, writing level and translation direction; include
  natural Hebrew, British spelling, rare valid phrasing, negation, right answer with wrong
  reasoning, off-topic. Blind sample with adjudication, denominators and CI. Alternative:
  verified open keys for bounded tasks, or an agreed human rater for essays; if neither,
  pause the decision. Acceptance: each checker passes separately in the strata where it
  may decide; unclassifiable answers stay open.
- **A04 Day-30 deletion has several owners** (privacy, critical). TTL and "expired" do not
  prove that caches, old device copies, HTTP logs, provider backups or feedback output no
  longer reproduce text; a daily job may lag up to a day; a paused DB does not run it.
  Fix: data-flow table per copy (owner, creation, expiry, disposal, proof, suspension
  effect); keep one-off text out of debug/trace/export; feedback from codes and generic
  examples. Alternative: volatile draft until server confirmation and local evaluation for
  bounded tasks. Acceptance: a unique test text is readable before expiry and unreachable
  on every allowed path from expiry, incl. restore and retry. Approval: Q07.
- **A05 Two saves can each succeed and leave wrong content** (architecture/sync, high).
  KV write then Postgres reference; two devices on the same key; eventual consistency.
  Fix: immutable opaque id per content/version, original expiry, atomic compare-and-swap
  of the pointer in the DB; receipt only after link confirmed; repeated submit returns the
  same receipt without consuming quota again. Alternative: a single transactional store if
  it meets Q07 and suspension. Acceptance: two devices edit from the same version, one
  delayed; exactly one commit; opened content always matches the winning version.
- **A06 Save confirmation, suspension and restore refer to different data** (recovery,
  high, proven contract gap). Vault excluded from backup; restoring yesterday's DB can
  erase late test exposures and re-qualify seen questions. Fix: RPO and loss handling per
  data type (exposure reservations, country unlock, draft, job); after restore enter a
  recovery mode reconciling queues, versions, keys and expiry; quarantine tests possibly
  exposed in the missing window. Alternative: a tiny external exposure ledger without raw
  text, or conservative invalidation of affected test packs. Acceptance: after deliberate
  vault deletion and restoring an earlier snapshot, no false "saved", no exposed question
  in the measure, no learning failure caused by loss.
- **A07 A pending task can block a whole day** (product, high, proven). Friday, 50 min
  used, yesterday's submitted essay pending, AI down, plus mandatory review and a test.
  Fix: state table separating work still required from the learner, waiting on a service,
  and a decision needing approval for the gate. Alternative: a frozen plan showing only
  existing reviews. Acceptance: two implementers given the same clock, status, debts and
  inventory produce the same next task, remaining minutes and reason; test 72 h outage,
  text expiry and week crossing.
- **A08 Exam profile can be verified in more detail** (AmirNet expertise, high). Reference
  values:

  | Position / alternative | Content | Items | Minutes |
  |---|---|---:|---:|
  | 1, 2, 6 | sentence completion | 4 each | 4 each |
  | 3 | reading | 5 | 15 |
  | 4, 5 | restatement | 3 each | 6 each |
  | 7 and 8, alternative A | lecture/conversation | 5 over 3 recordings (~30/60/90 s) | 7 |
  | same positions | listening text continuation | 4 clips of ~20 s | 4 |
  | same positions | word formation | 4 | 3 |
  | same positions | grammar in context | 4 | 4 |
  | 7 only, alternative B | essay responding to a topic | 1, 90–120 words | 12 |

  Two experimental sections of the same type are possible. Lecture/conversation questions
  are written; listening replays are unlimited while the section clock runs; listening
  continuation has one speaker and stops with a tone before the end of a sentence; official
  software can read marked text aloud. Core 39 min, 45–53 with two sections, 51 with
  writing. Early advance requires answering all section questions; time does not carry
  over. First section medium, then adaptive. No item weights, level calibration or score
  formula are available; experimental sections may add up to ~2 points together; scale
  50–150; Haifa publishes 134 as exemption level; target institution undefined. 2027 starts
  a gradual change in listening and writing, speaking later. Fix: specify replays, player
  options, read-aloud, instructions, same type twice, showing/hiding questions; separate
  exam strategy (answer even when unsure) from guess reporting in mastery checks.
  Acceptance: zero score or exemption-chance display without calibration.
- **A09 Retention proof after nearby priming** (memory research, high). 24+72 h require
  ≥96 h from the initial pair; a gloss, dictionary audio or sibling sense near the check
  can refresh the answer; repeated automatic 12 h deferral can leave no clean slot. Fix:
  pin to each evidence the triggering event, logical day, sense, family and aid; schedule
  the check at the first clean opportunity before a hinting exercise; distinguish solution
  exposure from incidental reading. Alternative: keep FSRS and the gate clock as two
  forecasts; show the scheduled queue with a protected window. Acceptance: evidence Sun
  09:00 and 17:00; a check Mon 09:01 does not pass under the "later" rule; +72 h after
  success, evening help, fatigue, DST and item withdrawal all give defined results.
- **A10 Meeting every daily quota and still missing the exam** (cloud/AI cost, high). With
  120B, 40 decisions/day use the whole 8,000 internal budget; 60 requests/day leave a debt
  of 20 before retries; 900 validation decisions compete with learning. Fix: plan by job
  arrival and daily completion capacity; report the age of the oldest job and time to
  gate. Alternative: local rules first; a cheaper model only after the same quality test.
  Acceptance: multi-day load and provider outage; every job finishes in the defined time or
  gets a status and an equivalent path; no call to a paid route even if budget computation
  fails.
- **A11 Queue protection is not grade protection** (security/AI, high). A model can return
  valid JSON with false feedback due to text inside the answer, pasted content or
  intermediate output; a forged rubric in client metadata can replace the criteria. Fix:
  load a signed rubric and item version server-side, separate fields, minimal Worker
  permissions, structural and semantic output filter; contract on who may write evidence
  vs only propose. Acceptance: defensive tests with conflicting instructions in answer and
  content, HTML, extra fields, stale request after rubric change → no privilege change,
  critical feedback error, double update or personal text in logs.
- **A12 Model reproduces numbers but not route feasibility** (learning research/capacity,
  high, proven). Code aggregates senses, no FSRS, prior debts, item-specific difficulty,
  exhausted assets or rubrics; on absence days backlog stays from the previous day. Fix:
  correct debt measures, publish the bridge minutes ↔ senses ↔ evidence ↔ families; add
  scenarios with the real learning start and a pilot. Alternative: show only an hours
  budget and a conditional range. Acceptance: test where 96 h cannot be completed before
  the exam → debt and time block flagged even with minutes left.
- **A13 Independent operation needs an ownership chain** (operations/identity, high).
  Learner reset email depends on Auth, sender account, 2FA and app password; Supabase
  documents a one-year window to restore a paused project; a project restored from backup
  may get a different URL, keys or user id. Fix: ownership/dependency table for admin
  account, sender mailbox, GitHub, Cloudflare, encryption keys, VAPID, return URL; separate
  owner sign-in to provider consoles from learner email recovery. Acceptance: the site
  owner, with Hebrew instructions only, restores a trial project, receives a valid email,
  signs in on both devices and sees the same progress.
- **A14 Reminder service level undefined** (feasibility/QA, medium). A 5-minute scan does
  not send exactly at 19:02; a push-provider ack is not display; offline devices force a
  choice between late, duplicate or skip; without opening the site that day there may be
  no daily_plan. Fix: define day-not-started, message ageing, local target time, dispatch
  and display windows; one id per day and device. Acceptance: check at 19:02 with
  completion 19:01:59, network back at 23:00, phone swap, permission denied, day never
  opened.
- **A15 UUID dedup does not define a learning opportunity** (architecture/QA, high). Two
  devices can create different UUIDs for the same task. Fix: server-issued opportunity id,
  submit nonce, evidence type, item reservation, expiry, plan version, receipt return after
  timeout; distinguish allocated / maybe shown / answered / decided; keep exposure
  uncertainty. Alternative: device lease in simulation. Acceptance: two concurrent actions
  with different UUIDs and the same opportunity → at most one valid mastery event, no
  double FSRS update, uncertain-exposure item never becomes fresh.
- **A16 Transfer to a new task is the missing teaching measure** (ESL teaching, high,
  improvement).

  | Skill | Activity matching preferences | Extra evidence distinguishing practice from transfer |
  |---|---|---|
  | Vocabulary | attempt from context, all senses at exposure, one sense per practice | delayed retrieval and interpretation in an original sentence with different cues; competing senses too |
  | Grammar | short rule, two contrasting examples, targeted feedback | mixed task without the rule title, use in a new sentence after a gap |
  | Reading | continuous reading of an accessible passage plus precise reading of a challenging one | academic text on a new topic; measure comprehension and time separately, with and without glosses |
  | Restatement | break down relations, compare two alternatives, write independently | keep quantity, time and negation with a different syntactic structure; also an unexpected valid answer |
  | Listening | allowed replays, transcript on difficulty, feedback on where meaning was lost | new clip and new voice without transcript; accuracy and time; log number of listens |
  | Writing | self-correction of an error explained in Hebrew, comparison with a model | a different original task later; feedback measured by false errors and re-application |

  Acceptance: a pilot shows per skill practice accuracy, fresh task and delayed check with
  denominators, aid and time; unmeasured areas are not shown as strengths.
- **A17 An audio error can look like English difficulty** (gamification/UX, medium, proven
  in demo). `listen` increments a counter before playback; two clicks open the transcript
  even without sound; "resume point saved" on test pause is not backed by storage;
  innerHTML navigation endangers keyboard focus; CSS LTR gives no pronunciation language
  to screen readers. Fix: distinguish play request / started / ended / error; show
  pending/confirmed save, focus management, `lang="en"` on English fragments, return to
  reading position; keep cheerful colours, realistic photos, journal and guide; test
  contrast on the photo itself. Alternative: tested file player, select instead of drag,
  readable text screen when an image fails. Acceptance: 320 and 360 CSS px, desktop, zoom,
  keyboard and TalkBack; a player error never produces difficulty evidence.
- **A18 Traceability matrix is not a runnable test suite** (QA, high, proven). 112 ids, but
  test_id templates are not results; "SPEC 4" does not map each condition to input data; a
  blank line before N13 breaks the Markdown table; R01 can mean requirement or risk. Fix:
  namespaces (REQ.R01 vs RISK.R01), many tests per requirement and vice versa; link
  section, version, oracle, fixture, owner and status. Acceptance: all 112 rows import, no
  A/B requirement without matching positive and negative tests, a failing test produces a
  visible blocker.
- **A19 An exam version can activate too early or an approval can be lost** (product/
  architecture, high, proven). Publication date, effective date and exam date differ;
  refusing approval without content loses the decision. Fix: separate exam, content and
  consent versions; activation by target date; locked session; policy for a withdrawn
  official notice. Alternative: manual administrative check per Q04. Acceptance: a
  writing/speaking notice effective after exam A and before exam B; early approval,
  refusal, date change and notice withdrawal; active profile matches date and consent;
  reports stay attributed to their version.
- **A20 Gate exposure and uncertainty are invisible in a single success measure**
  (assessment/psychometrics, high). 6/6 decided correct plus 4 uncertain = 100%
  conditional; with 4 answers in the first section, ">80%" requires 4/4; no minimum sample.
  Fix: show 6/10 unambiguous opportunities, 6/6 conditional accuracy, aid types and
  freshness; branching examples at exact boundaries; tag families at passage and meaning
  level. Acceptance: 3/4, 4/4, exactly 50% and 80%, two series at different levels and a
  contaminated test; no numeric inference to 134; unmeasured areas visible.
- **A21 A delayed decision is not a delayed memory check** (memory/AI/architecture, high).
  An answer submitted Monday can be decided Friday; if the gate or FSRS uses decision time,
  provider delay masquerades as a 4-day retrieval interval; if attempt time is used but
  events are applied in job-return order, a real late failure can be swallowed by an old
  success. Fix: store item shown time, server submit time, decision time and eligibility
  start separately; measure memory by retrieval events; recompute in canonical order when a
  late decision arrives. Acceptance: two answers a minute apart, judgement for the second
  the same day and for the first after four days → no fake 72 h verification; a third
  attempt after three days; job arrival order never changes the final state.
- **A22 A total inventory count does not guarantee feasible adaptivity** (content/QA, high).
  "Enough questions for next week" can pass while a hard reading section or a same-type
  experimental pair is missing. Fix: before starting, check that every allowed route
  continuation exists given exposures and reservations; count passages and independent
  families as well as questions; distinguish server reservation from actual exposure.
  Alternative: pre-allocate a checked tree of fresh sections, release undelivered branches,
  retire any possibly shown item. Acceptance: scenario X09 detects the shortage before a
  valid simulation starts; a section withdrawn after start keeps its state and a visible
  invalidation reason.

## 7. Service and library feasibility (docs checked 7 Dec 2026)

"Free" means a documented plan without a published personal end date, not a future
commitment. For every cloud service: real sign-up from Israel without a card, full account
deletion terms, continuous availability and per-asset usage rights were **not verified**;
proof from a matching account with no payment method, purchased credits or auto-upgrade is
required per provider.

| Component | Documented | Fit for 6 h/day, restore, alternative |
|---|---|---|
| Cloudflare Pages | Free, 500 builds/month, 20,000 files, 25 MiB/file; static asset requests free and unlimited; Functions count as Workers [S11, S55] | packed local reads reasonable; back up source assets, manifest and versions separately; alternative: other free static hosting after checking terms |
| Workers / Pages Functions | 100,000 req/day, 10 ms CPU/request, 128 MB, 50 subrequests [S12, S55] | 1,080 attempts × 5 requests = 5,400/day before polling; measure p99; alternative: RPC and Edge |
| Workers AI (GPT-OSS 120B/20B, GLM-4.7-Flash) | 10,000 neurons/day, reset 00:00 UTC, overage stops on Free; other models moved to paid [S13, S14, S22, S29] | no proven free writing alternative; never auto-switch to a new model version |
| AI Gateway, batch, stateful features | different logging/retention from plain inference [S22] | not needed |
| Workers KV | Free 100k reads and 1k writes/deletes/lists per day, 1 GB; per-key write limit; eventual consistency; expiration supported [S24–S27] | 780 writes/day estimate for one device; no continuous backup of raw text |
| Supabase DB/Auth/RLS/Storage | Free: 2 active projects, 500 MB DB, 1 GB files, 5 GB egress + 5 GB cached, 50k MAU; ~1 week low activity may pause; restore from dashboard up to one year; no automatic backups/PITR on Free [S15–S17] | Auth for one user is reasonable; risk is event volume and backup egress; the service key bypasses RLS; selective dump and separate permission/Auth/Storage checks; D1 or Firebase need a redesign |
| Supabase Cron / Edge Functions | pg_cron inside Postgres; 500,000 Edge invocations/month; 256 MB, 150 s wall clock, 2 s CPU [S35, S49, S56] | a 5-minute sample = 8,640–8,928/month ≈ 1.8% of quota; Cron also stops when paused |
| Supabase custom SMTP + consumer Gmail | custom SMTP supported, built-in SMTP limited; Gmail app password needs 2FA; ~500 messages/day [S18, S30, S31, S57] | risk is blocking, spam, sender permission and password revocation; test single-use link, expiry, link scanners, different device |
| GitHub Free / Actions / artifacts + Supabase CLI | 2,000 runner minutes/month, 500 MB artifacts; artifacts expire; schedules can be delayed [S17, S32–S33, S58–S60] | 5 min × 31 = 155 min; large output can block storage; never keep the only backup or key in the same repo; two encrypted owner-controlled copies |
| Web Push, VAPID, PWA | web standards; secure context and permission; endpoint expiry and TTL; no exact-time guarantee [S34, S50] | at most one daily study reminder per permitted device; renew the subscription after failure; site/email reminder does not meet the same requirement |
| ts-fsrs, Anki as reference | MIT, documented retention parameters [S10, S36] | pin library, runtime and parameters; identical event order; replay after evidence withdrawal |
| Piper and voices | local GPL engine; each voice licence and model card separately [S21, S37–S38] | pre-generation; human listening cost; back up settings, licensed files and hashes |
| FFmpeg | LGPL base; some components change the build licence [S61] | preprocessing; check volume, duration, cut boundaries and mobile seek |
| Web Speech API | voice may be local or remote; voices depend on device [S54] | demo or a tested fallback; pre-recorded files give consistent pronunciation |
| Phaser, JS/TS, Node, Python, PostgreSQL | Phaser MIT, PostgreSQL licence [S62, S63] | a matching game can work in plain DOM; measure RAM, touch latency and screen reader before choosing an engine; lock versions |
| NGSL and NAWL | 2,809 and 957 entries, CC BY-SA 4.0 [S19–S20] | document what is imported, dedup, attribution, derivative terms; AmirNet coverage not proven |
| Wiktionary/Kaikki, Wikimedia Commons | machine-extracted entries; per-asset licence and attribution [S41, S64] | preparation-time import, bilingual check, credits; keep source copy and permission |
| Firebase Spark (alternative) | no payment details for most components [S65–S66] | not verified for the full system; not a transparent swap |
| Cloudflare D1 / R2 | D1 Free 5M rows read / 100k rows written per day, 5 GB; R2 needs a subscription [S67–S69] | D1 alone gives no identity, SMTP or equivalent auth policy; R2 not approved for hard zero billing; prefer packed static assets for audio |

Savings without harming the goal: a dedicated game engine, 20 test forms per level per
position, a separate recording per word-exercise combination, and automated announcement
monitoring are not A requirements on their own. Journal, guide and mastery of all senses
remain central.

Card, account validity, service stop: Cloudflare advertises a free start without a card;
Supabase Free org lasts until deleted while a project can pause; GitHub blocks usage when
the allocation is exhausted with no valid payment method; Google may delete a consumer
account after ≥2 years of inactivity. Personal vs commercial: a Pages file may be public
even behind a sign-in screen; Free plan docs are not a licence to distribute content,
voice or images. The whole table is documentary verification and engineering estimate;
no cloud row is a practical PASS.

## 8. Reproduction and independent calculations

Four CSVs and three Python files were extracted to a temporary copy (Python 3.12.16);
part 14 ran without its exam-archive reader; parts 15–16 ran as-is.

| Part | Result | Inference limit |
|---|---|---|
| 10 and start of 14 | 23 rows: 82 MCQ, 4 typed, 1 writing task, 6 sections marked duplicate; after removing them 59+4 keyed questions plus writing | internal check only; duplicates detected per whole section, not per question; 2,481 occurrences / 1,009 forms not independently confirmed |
| 11 and rest of 14 | 24/24 rows identical, 480 runs; 113.5 is the exact median in the March/60/intermediate scenario, rounded to 114 | old-gate simulation; "no gate" is a research control only |
| 12 and 15 | 36/36 rows identical, 720 runs; March/60/intermediate: 113.5 vs 323.5 verified now, 84 vs 62 gate-block days | 1,200 code runs are not 1,200 independent experiments |
| 13 and 16 | 162/162 rows identical | no learning simulation in the envelope; 162 sensitivity points, not measurements |

Two code issues to fix before more research use: in 54 of 720 gate runs the final backlog
changed when recomputed on the end day (max gap 62; reproducible in part 15 with
28.2.2027, stress, size 100, gate ever, seed 9: backlog=0 but 62 words due ≤ end index),
because `if d in missed: continue` precedes the backlog computation; `peak_due` measures
arrival days only; `blocked_days` counts only days with budget for a new word. In part 14,
missing time fields default to 12 minutes and missing question headers count as one item,
so malformed input can look valid; an **original** fixture with a missing field, a mixed
section and a duplicated question across sections is needed, and mismatch must yield
"unknown" plus an exceptions report.

Personal time window: 7 Dec to end of January = 56 days inclusive. Exam on 1 Feb leaves at
most 56 h; 28 Feb → 56 + 27×6 = 218 h; 31 Mar → 56 + 58×6 = 404 h. The source's 224/410
count the end day itself, correct only for "study until end of day", misleading for a
morning exam. Compute from max(product availability day, learner start day) to the exam
hour with actual available minutes.

Per-sense envelope: February 13,440 gross min − 2,880 (eight long days) − 720 simulations,
× 50% = 4,920 min for words → 410 word equivalents at 8 min/sense and 1.5 senses/word.
March: (24,600 − 2,880 − 1,020) × 50% = 10,350 min → 862 word equivalents. 30 min
analysis per each of 12 February tests removes 180 min ≈ 15 word equivalents. New initial
exposure in the last four days may never reach the gate.

| Resource | Calculation and implication |
|---|---|
| DB growth | 1,080 attempts/day × 4 KB (assumed, incl. evidence rows and indexes) × 100 days = 432 MB; at 2 KB 216 MB; needs measured rate and an archiving procedure |
| DB egress | 40 KB × 1,080 × 30 ≈ 1.30 GB; a 100 MB/day backup adds 3 GB if counted as egress → 4.30 GB before retries |
| Backup | 2 copies × 200 MB = 400 MB; uploading a third before deleting = 600 MB peak > 500 MB; deleting before verifying the new copy risks restore |
| Draft writes | 6 × 3,600 ÷ 30 = 720 saves + 60 submits = 780; with 30% rewrites 1,014; two devices editing all 6 h = 1,440 saves before submits |
| AI | at 2k tokens each way: 200 / 90.91 / 83.8 neurons for 120B / 20B / GLM → 40 / 87 / 95 full calls in 8k; 120B with 2k in / 4k out = 336.36 ≈ 23 calls |
| AI validation duration | 900 × 200 = 180,000 → ≥23 days of 8k budget (≥11 with 20B); keeping 4k for learning → ≥45 days on 120B; plus 900 × two 3-min reviews = 90 h of raters |
| Statistical uncertainty | with zero errors the one-sided bound is `1 − 0.05^(1/n)`: n=149 ≈ 1.99%, n=59 ≈ 4.95%; 90 decisions out of 100 cannot also show 90% coverage via a confidence bound |
| Audio and test reserve | 4 clips × 3,766 entries = 15,064 files; 1 min at 64 kbps ≈ 0.48 MB; a 30-min file ≈ 14.4 MB (prove partial loading on phone); max bank by the same counting for 20 sets: 20×4 + 20×3×19 = 1,220 before experimental and reserve |

Time conclusion: no verified unknown-word count, start date, time per task, content
production rate or answer-checking capacity exists to declare the route feasible; no
conversion from word equivalents to score.

## 9. New edge cases X01–X15

| ID | Circumstances | Expected result after decisions close |
|---|---|---|
| X01 | phone completed a word, answer lost in network; desktop opens the same exercise with a new id | one canonical receipt; no two evidences; no reallocation of an exposed family |
| X02 | server issued a new section, response lost, nightly restore predates the allocation | "uncertain exposure", not a fresh test; weekly debt kept without fake readiness |
| X03 | KV write succeeded, DB paused, another version saved from a second device | no link to a wrong version; orphan key expires at the original time; learner sees what was saved |
| X04 | 429 in the evening before UTC reset; decision arrives after reset and after text expiry | no double quota credit, no output body stored, no learning failure; alternative task of the same type remains |
| X05 | last completion at the reminder time, device offline and back after midnight | stale message limited by the set TTL; no new reminder for another day due to retry |
| X06 | writing debt from yesterday, second simulation debt, no fresh test, teacher detected fatigue | predictable plan, clear reason, review/practice allowed per the A07 decision; no hidden threshold lowering |
| X07 | an item used for the gate is withdrawn during the unlock transaction | one binding order; earlier withdrawal prevents unlock; an already-approved achievement stays and a correction is created |
| X08 | profile change takes effect during a simulation and the exam is moved earlier | session version unchanged; report attributes the result to its version; plan proposal re-checked |
| X09 | 500 "fresh" items overall but zero hard restatement sections for position 5 | shortage detected by type, position, difficulty and exposure family before the test starts; no dead-end branching |
| X10 | a valid rare phrasing rejected twice; the same checker is also the fallback | results not independent; stop accumulating failures; route to a verified equivalent check |
| X11 | draft created 30 days minus a minute before an edit; only a one-letter fix saved | behaviour per draft identity and consent; explains expiry; never extends the original's life |
| X12 | new backup exceeds the quota and the encryption key was rotated since the last backup | at least one valid copy and a matching key remain; copy age and real restore result measured |
| X13 | 5 free hours the day before the exam; system could introduce 40 more words | no forecast of 40 verifications; shows the gate window cannot complete; practice within the approved plan |
| X14 | an approved grammar item also appears in a background photo, transcript or distractor explanation of an earlier section | exposure tagged across channels; an exposed exercise is not an independent measure even with different file ids |
| X15 | active account but SMTP disconnected, generic response, and the DB also fails | no account-existence disclosure; independent Hebrew help page; operational check distinguishes email from DB failure |

## 10. Acceptance-test and traceability improvements

Every test pins spec and content version, starting point, clock, input events, allowed
states, what must not change, measurement data and decision evidence.

| Group | Practical change to the suite |
|---|---|
| P01–P09 | two test identities, anonymous user, two devices, real restore; billing matrix per provider; exam date on both sides of effectivity, consent and refusal |
| D01–D04 | diagnosis interrupted across a day boundary, unsampled sub-skill, guessed word; "not yet measured"; story starts after the initial part |
| V01–V08 | polysemous item, homograph, abstract word, phrase without opposite, word whose spelling is not required; dictionary appearance without new mandatory allocation |
| M01–M10 | truth table at time boundaries, help via another device, item withdrawal, hesitant retrieval, sibling sense, past verification and current loss; evidence, unlocks, FSRS version and due before/after |
| G01–G05 | whether help matches the error type; application without the rule name, in lesson and story; notebook matches state after evidence withdrawal |
| R01–R08 | new vs repeated passage; a gloss invalidates only the evidence it revealed; valid rationale per distractor; negation/quantity change in independent restatement |
| L01–L03 | good playback, failed seek, voice unavailable, new clip and accents; technical failure never opens the transcript as difficulty nor lowers mastery; replays inside the section clock |
| W01–W07 | sentence/paragraph/essay × length/content/Hebrew × decision; self-correction before the model, 429, valid alternative, personal info, untrusted instruction, waiting time; external gold |
| S01–S10 | start-to-end route with a real gate, interruption mid-task, device switch; same target in two templates; solvable from the English without cultural knowledge |
| U01–U06 | each colour scheme on different photos, focus after selection, error description in voice/text, zoom and touch; see a real example before Q08 |
| T01–T12 | Jan–Feb transition, 15-minute day, 50 minutes already used, fatigue, missing/changed date; yesterday's work kept in the approved order |
| E01–E11 | X05–X09, two simulations, phone and desktop, hidden clock, read-aloud, section expiry, two exam versions; record what is logged when a test is invalidated |
| N01–N19 | combined content withdrawal, backup, quota and permissions incl. evidence withdrawal and historical unlock; licence per final asset; AI output validity; inventory counters per route |

Example executable test **QA-TTL-02** (N11/N15/W04/N17): controlled clock, synthetic text,
mocked failing provider. Create an answer at T, fill the quota, enqueue. At T+30d−1s an
authorised read is allowed; at T+30d reads and new sends are forbidden; a late provider
reply is not written as feedback text and TTL is not extended. Restore yesterday's backup
before opening access; verify practice measures and waiting status are handled once.
Attach clock, version, actions and opaque ids only. A mocked clock does not prove physical
deletion.

Example planning test **QA-DAY-04** (T04/T12/E10/N17): 50 minutes already used on a
service day, a previous task needing 15 minutes, two test debts and 8 reviews. On a normal
day the task remainder is kept; the day cannot be declared a simulation day just to get
more time for an ordinary task. Next day: finish the remainder, decide on the test debt,
count time already used. Re-run with a task already submitted and pending on the server.

## 11. Technical and pedagogical alternatives

| Difficulty | Alternative keeping the learning goal | When to reject it |
|---|---|---|
| unexpected valid translation | local acceptance against a checked variant set; the rest to a verified checker; new retrieval evidence for the same sense in another family | if the choice alternative reveals the answer or only string similarity is checked |
| essay nobody can decide | immediate basic feedback on measurable features, deferred deep check or an agreed available rater | if a word count, sentence choice or untested model grants a pass |
| word chapter too large | plan countries by minutes per sense and mandatory evidence; keep reading/grammar tasks in the same country while waiting | if mandatory words are added on every wait, pushing the gate away again |
| persistent reading/listening difficulty | explicit teaching of linking cues, continuous reading at an accessible level, short passage analysis after an attempt, fresh passage for measurement | if the success measure includes answers given after the solution was revealed |
| platform limits | static hosting for media, SQL for state, local code for bounded exercises | if a paid plan, an always-on computer, typed content in non-expiring backups or a non-expiring browser draft is required |
| exam-profile uncertainty | manual monitoring by an owner with an official source, versions and approval; original practice simulations until calibration | if the profile changes silently, an official question is copied, or exemption percentages are shown without basis |

## 12. Product questions for the client (historical)

1. **Q07** — after 30 days, is proof of deletion of every internal provider copy required,
   or is full inaccessibility, deletion from active stores and no restore from site backups
   enough? (Later decided: see Appendix A.)
2. Which draft loss is acceptable if text was typed and the phone closed before save
   confirmation?
3. When the learner's work on yesterday's task is done and only the checker is down, which
   plan tasks may start while the gate stays locked? After what wait should the route show
   as at risk?
4. How late is a reminder still useful, and when should it not appear? Is a reminder needed
   on a day not yet opened?
5. **Q08** — after a demo showing waiting, error and return to task, which country route,
   journal page, illustration and colours are approved?
6. If authoring hours show the full route will not be ready, is delivery in pre-verified
   packs on a known schedule acceptable? What is the latest useful start date? May a human
   rater see answers if free?
7. If an exemption at a specific institution is needed, which one? 134+ can stay a personal
   target. Exam date, simulation day and reminder time stay UI settings.

## 13. Practical gates for developer and professionals

| Gate | Owner and entry | Required evidence and stop condition |
|---|---|---|
| G0 accounts and cost | developer and account owner; Free test accounts only | proven no-billing route, real access to every model id, measured usage/errors, config restore; never buy access for a trial |
| G1 content and checking | English expert and independent rater; original content only | country pack, separate rubrics, work times, documented holdout; separate PASS for accuracy, coverage, Hebrew feedback, privacy, throughput |
| G2 ownership and data | developer and site owner, after Q07 and the draft contract | real sign-in and email reset, RLS per action, key/secret check, pause/restore, measured RPO/RTO, JWT validity, expired content; live environment with synthetic data |
| G3 engine | developer and specifier, after decision tables | event replay, reviews and failures across a study period, two devices and server times, question availability per gate, identical result on re-run |
| G4 usage and transfer | designer, client and language expert | physical Android phone and desktop; image, audio, seek, keyboard, screen reader, 14 edge states, story tasks, independent transfer check |
| G5 real week and load | developer/QA, no real data until privacy closes | six hours of synthetic activity and separately measured human use; push with the site closed, test shortage, SMTP and AI failing together, plan debt and restore |
| G6 handover | site owner operates from a Hebrew-only guide | 112-requirement table with evidence, blockers, ownership and fault actions; usable without the developer holding a password or a running computer |

## 14. Recommended fix order

| Priority | Work | Dependency and exit |
|---|---|---|
| P0 immediate | A01 rights; A04/Q07 deletion wording; A02 owner and content throughput; client and rater availability | before handing over the corpus, investing in a large bank or committing to a date |
| P0 parallel | A03/A10 gold bank, quality test and quota plan; A05–A06 draft and restore contract | define the day a checker/vault is unavailable; synthetic data, no product deployment |
| P1 before freezing the spec | A07/A09/A12/A15/A19 state tables, exam dates, evidence unit, clock source, event replay | no daily planning decision left for the developer to invent; Q01–Q06 not reopened |
| P1 before dependent components | A08/A13/A14 exam profile, Gmail, push, backup and six hours | account and device result per material dependency, with a tested fallback or explicit blocker |
| P2 before full implementation | A16–A18/A20, Q08 approval, verified route and full test table | dated spec pack, manifest, client acceptance, remaining risk areas, re-test date |

## 15. Sources (checked 7 Dec 2026)

- S01 https://www.nite.org.il/other-tests/amirnet/tips/
- S02 https://www.nite.org.il/other-tests/amirnet/faq/
- S03 https://www.nite.org.il/news/notice-260326/
- S04 https://www.nite.org.il/using-practice-tests/
- S05 https://doi.org/10.1111/lang.12479
- S06 https://doi.org/10.1017/s0272263116000280
- S07 https://doi.org/10.1177/13621688211053525
- S08 https://doi.org/10.1111/modl.12671
- S09 https://www.cambridge.org/core/journals/language-teaching/article/how-effective-is-second-language-incidental-vocabulary-learning-a-metaanalysis/E38E3468FD2090B1FA3051051DE8E70C
- S10 https://docs.ankiweb.net/deck-options.html
- S11 https://developers.cloudflare.com/pages/platform/limits/
- S12 https://developers.cloudflare.com/workers/platform/limits/
- S13 https://developers.cloudflare.com/workers-ai/platform/pricing/
- S14 https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
- S15 https://supabase.com/pricing
- S16 https://supabase.com/docs/guides/platform/free-project-pausing
- S17 https://supabase.com/docs/guides/platform/backups
- S18 https://supabase.com/docs/guides/auth/auth-smtp
- S19 https://www.newgeneralservicelist.com/new-general-service-list
- S20 https://www.newgeneralservicelist.com/new-academic-word-list
- S21 https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md
- S22 https://developers.cloudflare.com/workers-ai/platform/data-usage/
- S23 https://developers.cloudflare.com/workers-ai/concepts/decision-models/
- S24 https://developers.cloudflare.com/kv/api/write-key-value-pairs/
- S25 https://developers.cloudflare.com/kv/concepts/how-kv-works/
- S26 https://developers.cloudflare.com/kv/platform/pricing/
- S27 https://developers.cloudflare.com/kv/platform/limits/
- S28 https://www.coe.int/en/web/education/-/common-european-framework-of-reference-for-languages-learning-teaching-assessment-14
- S29 https://developers.cloudflare.com/workers-ai/platform/errors/
- S30 https://supabase.com/kb/troubleshooting/using-google-smtp-with-supabase-custom-smtp-ZZzU4Y
- S31 https://support.google.com/accounts/answer/185833
- S32 https://docs.github.com/en/actions/reference/limits
- S33 https://docs.github.com/en/billing/how-tos/set-up-budgets
- S34 https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- S35 https://supabase.com/docs/guides/functions/limits
- S36 https://github.com/open-spaced-repetition/ts-fsrs
- S37 https://github.com/OHF-Voice/piper1-gpl
- S38 https://huggingface.co/rhasspy/piper-voices
- S39 https://doi.org/10.20806/KATEJOURNAL.30.0_139
- S40 https://doi.org/10.1111/lang.12553
- S41 https://kaikki.org/dictionary/English/index.html
- S42 https://www.nite.org.il/other-tests/amirnet/practice-test/lecture-conversation-and-questions/
- S43 https://www.nite.org.il/other-tests/amirnet/practice-test/listening-text-continuation/
- S44 https://www.nite.org.il/other-tests/amirnet/practice-test/writing-task-verbal-prompt/
- S45 https://doi.org/10.1111/modl.12189
- S46 https://admissions.haifa.ac.il/english-language-proficiency/
- S47 https://genai.owasp.org/llm2026/llm012026-prompt-injection/
- S48 https://www.w3.org/TR/WCAG22/
- S49 https://supabase.com/docs/guides/cron
- S50 https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription/expirationTime
- S51 https://doi.org/10.1007/s10648-025-10068-6
- S52 https://doi.org/10.1111/flan.12726
- S53 https://eric.ed.gov/?id=EJ1423906
- S54 https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService
- S55 https://developers.cloudflare.com/pages/functions/pricing/
- S56 https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations
- S57 https://support.google.com/mail/answer/22839
- S58 https://docs.github.com/en/billing/concepts/product-billing/github-actions
- S59 https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository
- S60 https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- S61 https://ffmpeg.org/legal.html
- S62 https://phaser.io/download/license
- S63 https://www.postgresql.org/about/licence/
- S64 https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia
- S65 https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- S66 https://firebase.google.com/docs/auth/limits
- S67 https://developers.cloudflare.com/d1/platform/pricing/
- S68 https://developers.cloudflare.com/r2/get-started/
- S69 https://developers.cloudflare.com/r2/pricing/

Supplementary docs checked: Supabase RLS, Supabase PKCE, Wikimedia Terms of Use,
TypeScript, Node.js, Python licences, Supabase CLI, Workers AI model cards (GPT-OSS
120B/20B, GLM-4.7-Flash), Workers AI rate limits, AI Gateway logging, RFC 8030, RFC 8292,
Supabase production checklist, Google terms, Workers pricing, Cloudflare free start,
Supabase subscription management, Google inactive-account policy.

## 16. Final assessment

Fit to hand to a review agent or a developer with a brief limited to feasibility trials;
**blocked for full implementation and for a date commitment**. What would change the
decision: **one complete, scheduled, reproducible route** — original licensed material for
every required skill, measured editing time, open-answer evaluation by a checker that
passed the matching test, delayed memory proof, country transition after a fault, history
restore and zero billing possibility on the chosen accounts; then proof that follow-on
inventory and preparation pace suffice until the exam. Even passing these gates would not
guarantee a score of 134+.
