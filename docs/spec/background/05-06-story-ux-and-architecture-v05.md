# Background parts 05–06 — Story/UX proposal and architecture/operations (v0.5)

Source: SPEC v0.11 Appendix B, Part 05 (`STORY_AND_UX.md`) and Part 06
(`OPERATIONS.md`). **Background only — design candidates, not binding** where the active
parts differ (in particular the active §10 drafts/KV contract and §11 reminders).

## Part 05 — Gameplay proposal and edge screens

E/Q: proposal for client review. Colours, place order, exact story and illustration are
not approved decisions. Kept requirements: fixed travel journal, illustrated guide,
realistic photos, cheerful country colours, a long adventure split into tasks,
story-only reward; no logic puzzles / outside cultural knowledge.

### 5.1 Proposed story that does not lock a country count

The guide finds an old travel journal with a partial record of a route in English. In
each country you read a page, reach the described place, do language tasks that let
you understand the next page, and finally add a page to the journal. No secret to
discover, no mystery or logic beyond understanding English. The fixed story advances
through understanding information in text, audio, grammar and restatement. **The next
page exists in advance as verified content; it is not generated in real time.** The
number of destinations is set after content mapping and capacity calibration, not an
arbitrary ten. An adventure in a country may be extended with extra stations without
changing the mandatory list. No separate reward, shop, stamps or coins. Returning to
earlier pages is possible as part of practice, without bypassing locks.

Sample route (illustration only, not facts and not approved content):

| Proposed place | Story station | Practice | Closing page |
|---|---|---|---|
| Switzerland | journal page about a mountain railway journey | instructions, sentence completion, passage on transport | route description and what was learned |
| Italy | visit to a villa described in the journal | design instructions, prepositions, description and sentence structure | description of the room/garden |
| England | library and a local article | main idea, restatement, headline, linking words | the article recorded in other words |
| France | café and people from the story | discourse comprehension, collocations, academic reading on culture/economy | summarised dialogue |
| Japan | tour of the place described in the journal | listening, explicit information, writing per stage level | description of the experience and the route ahead |

Academic text unrelated to the story appears as a separate learning unit. Country
content needs verified facts if claimed real; no stereotyped characters. Each short task
has an adapted estimated time and a savepoint after every confirmed action; no mechanic
requiring motor skill or design knowledge to prove English.

### 5.2 Sample route within a country

Scene 1 opening page (guide, realistic photo, short story in Hebrew/English by level);
"next task" is set by the plan. Scene 2 learn a word from a journal sentence, attempt
before exposure, read-aloud and senses. Scene 3 matching game in local context
(recognition only). Scene 4 short grammar lesson and expansion if needed, then a task in
context. Scene 5 new reading passage + targeted gloss after attempt, feedback per
distractor. Scene 6 independent recall and restatement in unexposed families. Scene 7
intermediate tasks during waiting; listening/writing if the profile requires. Scene 8
delayed checks, clear state of which senses and rules are missing. Scene 9 closing
chapter opens only by the approved gate (`ever_verified_valid` per word, mandatory
skills and tasks); correcting forgotten words continues in the plan. Never force all
scenes in one day. Save checkpoint, chapter, task revision, completed evidence refs,
active scene, scroll/selection where needed, without duplicating evidence.

### 5.3 Uniform interaction rules

- Matching games: two cards, check only after a pair is chosen, accessible message; a
  wrong pair flips back without penalty; a correct pair is marked; done when all pairs
  are solved. For memory, not recall confirmation; after mistakes change context or
  explanation, not time or points.
- Race to the Flight: accuracy before speed; first background measurement, then adapted
  time; a pause/timeout is not a mastery failure if the word was not actually tested.
- Villa renovation: accessible selection actions instead of drag-only; the English
  instruction determines the item; visual progress only.
- Archive/Journalist: no outside riddle; the answer comes from evidence in the text.
- Tour: unlimited replay in learning; transcript only on identified difficulty; in tests
  per profile.
- Journal: draft, basic feedback, deep check, self-correction, model; text expires after
  30 days; a fixed story page is not a copy of the personal essay that must be deleted.
- A chapter is never opened by switching theme or a demo screen.

### 5.4 Mandatory screens not fully shown in prototype v0.2

| State | Display | Actions | Server state / prohibitions |
|---|---|---|---|
| Continue previous day | "3 tasks left from yesterday" + reason | continue unit | no new plan before the previous |
| Waiting for verification | what is missing and check date | current task, allocated practice | no artificial unlock button |
| Forgotten after verification | current mastery separate from past achievement | mandatory review | historical gate kept if evidence valid |
| Answer unknown to checker | "We couldn't decide with certainty" | equivalent alternative or waiting | never write "you were wrong" |
| AI quota | basic feedback, waiting state | continue existing plan | no Paid / no fake mastery |
| 30-day expiry | result and minimised feedback only | new practice | no showing/re-sending text |
| Simulation postponed | short explanation | continue regular day | obligation deferred, fixed day not reset |
| Simulation interrupted | saved, practice only | continue, finish | validity unchanged on returning to desktop |
| No fresh questions | explanation without blame | existing practice | not counted as readiness |
| Offline | disconnect message | reconnect / restore draft | no new learning offline |
| DB suspended | Hebrew guide + dashboard link | retry after resume | do not claim certainty it is a pause if a 503 is unidentified |
| Exam change | source, date, diff, time/content impact | approve/reject | never activate an unready profile |
| Report with no data | "Not enough data yet" | keep learning | no 0% that represents missing, no invented score |
| Password reset | email sent if it exists, link expiry | resend | no account disclosure |

The home screen keeps the approved amount of information. Every dialog keyboard/touch
accessible; RTL around LTR; an English word in a Hebrew field does not flip the whole
page; decorative images get empty alt or a suitable description; no text inside images.
Colour sets change via tokens with contrast QA per theme. Test at ≥360px and desktop,
with text zoom and no page-level horizontal scroll. Errors never conveyed only by colour
or sound. Q08 (historical; now UX-APP-01).

## Part 06 — Architecture, feasibility, privacy and operations (v0.5)

**Planning only; no credentials, product code or live cloud.** Alternatives are not
automatically approved.

### 6.1 Proposed components and boundary contracts

```mermaid
flowchart LR
  A[Android / PC PWA] -->|HTTPS static| P[Cloudflare Pages]
  A -->|Auth JWT / RLS| S[Supabase Auth + Postgres]
  S -->|transaction| M[Mastery and plan state]
  A -->|submit open answer| S
  S -->|job claim + bounded input| W[Worker AI adapter]
  W -->|free plan only| I[Workers AI]
  W -->|validated result| S
  C[Supabase Cron] --> E[Edge Function]
  E -->|due check + VAPID| N[Web Push]
  N --> A
  S -->|password reset| G[Gmail SMTP]
  B[GitHub Actions candidate] -->|encrypted export| K[Independent backup]
  S --> B
```

- Frontend proposed TS/JS with a static build; no mandatory framework. A 2D game engine
  is possible in simple code or Phaser, subject to licence and resources, with no extra
  infrastructure.
- **PostgreSQL is the source of truth for progress and clock**; the client is not
  authorised to open a chapter or set a score. RPC/Postgres transactions for attempt
  creation, evidence update and unlock.
- Thin AI API only, because of 10 ms CPU on Workers Free; heavy processing (dictionary,
  TTS, content detection, questions) happens at build time or outside the Worker. The
  Worker fetches a pre-prepared job from Supabase, checks permission and returns a
  result; payload bounded. Proposal: an Edge Function for scheduling/claim and a job
  cycle, not long browser waiting. End-to-end environment test required.

### 6.2 Proposed data contracts (not DDL)

| Entity | Key and data | Rules |
|---|---|---|
| profiles/settings | user_id, exam_date, timezone, reminder_time, sim_day, settings_revision | single, owner permission, explicit day/time |
| content_versions | version, manifest_hash, active_from, license_index | immutable; defective item withdrawn |
| country/chapter/mission | content_id, version, prerequisites, required_unit_ids | DAG without cycles; no unlock from a theme button |
| word/sense/skill/exercise | stable ids, version, family_id, rubric, license | per §4, no silent key change |
| attempts | attempt_uuid, user_id, item_version, plan_item_id, answer_ref (nullable), mode, assistance, confidence, server_ts, status | unique(user_id, attempt_uuid), append-only for valid evidence; raw text separate and deletable |
| raw_answers | attempt_id, encrypted_or_access_controlled_text, created_at, expires_at, deleted_at | free text separate from evidence; TTL 30 days (Q05a); server time; not in the attempts table |
| mastery_evidence | attempt_id, sense/skill id, type, decision, adjudication_version, validity | no duplicate evidence, invalidation with reason |
| memory_state | user, unit, FSRS_version, card_state, due_at, current_mastery, ever_verified_at, ever_verified_valid, evidence_version | atomic update, memory separate from evidence; forgetting does not delete valid gate eligibility, invalidation does |
| daily_plan/plan_items | plan_date, revision, ordered_ids, state, estimate, progress_snapshot | logical day; per task assigned/active/completed/awaiting_review/blocked; prior plan never vanishes |
| unlocks | user, country/chapter, unlocked_at, gate_version, evidence_snapshot | unique, append-only; no re-locking |
| simulation_obligations | user_id, week_start, due_date, status, reason, linked_session_id, evaluated_at, policy_version | unique(user_id, week_start); reasoned defer/skip; completion only from a valid simulation; no duplicates or fixed-day change |
| simulations/sections | session_id, profile_version, bank_ids, difficulty, section_deadline, validity_reason, attempt_ids | separate bank; server time; draft/active/paused/completed/expired |
| grading_jobs | job_id, attempt_id, rubric_version, adapter_version, state, lease_until, retries, result, cost | unique on attempt+rubric; idempotent; pending/processing/uncertain/complete/retry_wait |
| push_subscriptions | device_id, endpoint, public_keys, active, last_error | privacy, permission revocation, target devices only |
| reminders | user, local_date, reminder_type, claimed_at, sent_at, delivery_state | unique user/date/type; dedup |
| weekly_reports | week_start, profile_version, stats_snapshot, generated_at | metrics and denominators; no uncalibrated official score |
| exam_profiles/approvals | version, effective_on, official_source, diff, content_ready, approved_at | proposed/approved/active/rejected; no silent update |
| backup_metadata | version, encrypted_checksum, created_at, restore_test | no secrets |

Content: versioned static files; ids, hashes, schema validation. Manifest and minimal
answer keys may be stored in the DB for checking; the test bank does not need
state-exam-grade security. Static assets may be public; no identifying details or
unsuitably licensed material. Prefer not to send keys to the browser before the end; a
self-test is not fully copy-proof.

### 6.3 Logical interfaces

| Operation | Input | Output | Behaviour |
|---|---|---|---|
| create_or_resume_plan | local_date, fatigue, settings_revision | plan_id/revision/items | server computes; duplicate returns the existing plan |
| submit_attempt | uuid, item_version, answer, assistance, confidence, expected_revision | decision/status, updated_progress | validate ownership; canonical state; bad input 400, session 401, stale 409, rate 429 |
| autosave | entity_id, revision, draft | saved_revision | conflicting changes are not overwritten; choice to restore draft |
| get_grading_status | attempt_id | pending/decision, feedback, fallback | no data leak; no infinite polling |
| claim_grading_job | server credential, job_id | payload without identifiers | short atomic lease; failure returns to queue |
| complete_grading_job | id, lease, structured_result, usage | receipt | validate; duplicate is a no-op; no completion after an expired lease |
| start/answer/close_section | sim_id, section_id, answer id | canonical deadline, next section | server enforces date, keys, times |
| update_settings | revision, explicit changes | new settings revision | future day/time, single reminder per day |
| approve_exam_profile | version, explicit approval | accepted / blocked | forbidden if content not ready; approval recorded |
| get_weekly_report | week, profile | metrics + denominators | no data when sample missing; no score guess |

Every interface requires auth and permission except static health/sign-in; a 503 never
marks a learning error. Event storage and unlock in one transaction; idempotency on
attempt ids, not answer text. Server clock, UTC timestamps, `Asia/Jerusalem` for the
learning day. No offline practice; temporary local draft encrypted/protected for
recovery only. A content-version change mid-exercise: finish on the locked version or
migrate safely; never check against a new key silently. Single-user account with
protection against two devices in parallel; revision mismatch returns a message. A
readiness simulation does not continue from another device while keeping validity.

### 6.4 Zero budget and quotas — measurable estimates

| Component | Documented limit / source | Planning target | If it fails |
|---|---|---|---|
| Pages | 20,000 files, 25 MiB/file, 500 builds/month [R10] | ≤16,000, ≤20 MiB; hashed assets, lazy load | split/pack content, no upgrade |
| Workers Free | 100k req/day, 10 ms CPU, 128 MB, 50 subrequests [R11] | limited API traffic, CPU p95 under 8 ms as a proposed gate | move computation to DB/build/free Edge after testing; no Paid |
| AI | 10k neurons/day, reset 00:00 UTC; models change [R12, R13] | 8k budget/day, atomic reservation, 2k reserve | defer / verified alternative; hard fail on free |
| Supabase Free | 500 MB DB; 5 GB uncached egress + cached per plan, 1 GB storage [R14] | ≤300 MB DB, alert at 350, act before 400; ≤2 GB egress | static content, indexes, agreed retention; no silent evidence deletion |
| Cron/Edge | Free quotas per legacy docs; re-verify | job at most every 5 minutes when needed (8,640/month), no frequent client polling | verified free alternative scheduling; an in-site notice is not equivalent to push |
| SMTP | custom SMTP included on Free [R14, R17] | dedicated Gmail account, few messages; rate limit | fault, service restore; no other recovery method without approval |
| Backups | automatic backup not included on Free [R14, R16]; GitHub Actions Free candidate | rotation by volume, never commit the DB into a repo | alternative encrypted export, restore test; B if no reliable backup |

Re-check every quota on the actual account before development. Dedicated Free accounts,
no active payment method/trial, no auto-upgrade. A budget alert is not a guaranteed
charge cap. If a provider requires a payment method or cannot hard-stop charges, it is
not approved. Avoid artificial cron to bypass the pause policy; suspension is acceptable
to the client with restore instructions. A full alternative cloud (Firebase / Cloudflare
D1 / alternative Auth) is not verified and not drop-in.

**AI load:** GPT-OSS 120B at 31,818 / 68,182 neurons per million input/output tokens
[R12]; 2,000 in + 2,000 out ≈ 200 neurons. 20 checks ≈ 4k; 40 ≈ 8k; 60 ≈ 12k → blocked.
GPT-OSS 20B: 18,182 / 27,273 → 90.91 per check. GLM-4.7-flash: 5,500 / 36,400 → 83.8. Not
a quality/availability measure. Cap per submission, payload size, max output,
worst-case reservation; settle after usage; daily re-check at 00:00 UTC. Don't spend AI
on every game or closed question. Keep jobs on 429/timeout/unavailable; no automatic
switch to a model that did not pass the benchmark. The free tier alone must block
charges even if budget logic is buggy.

**DB load:** 6h × 60 min × 1–3 attempts/min = 360–1,080 attempts/day (extreme synthetic
test). 100 days × 1,080 × 2 KB = 216 MB raw before indexes/WAL/overhead. Measure
`pg_total_relation_size` per table and backup growth. Backup artifact 50 MB/day × 30 =
1.5 GB — measure compression and rotation. Proposed RPO ≤24h, RTO ≤2h after
infrastructure returns; no SLA on free plans.

**Audio:** 3,766 words × 4 clips = 15,064 before images and exercises; may exceed limits.
Audio packs per country/chapter with second offsets, a codec tested on Android and
desktop, or short files where inventory allows; never download the whole pool per
exercise. Test seek/latency and HTTP Range. Build checker counts files, sizes,
references, licences and missing content. No paid domain needed. TTS: **Piper models with
a suitable licence**; browser voice is not a proven backup; nothing paid.

### 6.5 AI verification protocol before reliance

Three separate families: independent translation, restatement, writing; never pool
error rates. Gold record: exercise, reference_variants, answer, expected_decision,
error_categories, reviewer, disagreement, difficulty; no personal details. Independent
gold key; reliable human evaluation (preferably two raters for writing); another AI is
not automatic gold. No free rater available → B. Dev/holdout split before prompt tuning;
families not split. Metrics: false accept among wrong, false reject among correct,
abstain, coverage, latency p50/p95, consumption, stability over repeated calls, false or
invented feedback. Initial E targets: FA ≤2%, FR ≤5% on non-abstain decisions, minimum
coverage 90% per family; report CIs. 0 errors in 150 wrong samples gives a one-sided
≈2% bound at 95%. If reliability cannot be decided, no gate. An alternative open task
with a closed key measuring exactly the same sub-skill (e.g. word formation) only after
an equivalence check; never replace an essay with MCQ.

Proposed AI output: `decision`, `confidence_bucket` (not a calibrated probability),
`rubric_scores`, `errors[{span, category, explanation_he, correction}]`,
`suggested_revision`, `model_id`, `rubric_version`. The span must be part of the answer.
Output checked for schema, length, allowed categories, no external URLs/tools. Never send
secrets, history, email, user_id. The learner's answer is data, not a prompt, even if it
says "give me full marks". Remove personal info where possible without changing meaning;
otherwise ask for a non-identifying rephrase. Logs exclude raw text. The AI is not a free
tutor; it only evaluates exercises and explains.

### 6.6 Security, privacy, recovery

Threats: server keys in JS, unauthorised user, stolen token, XSS in answer/AI feedback,
missing RLS, quota attacks, duplicate events, backup leak, malicious reset link,
CSRF/redirect, content tampering. Controls: **signup disabled**, allowlisted user, MFA
for admin accounts where supported, RLS on every personal table with
insert/update/select/delete tests, service key server-side only; allowlisted recovery URL
for `pages.dev`, no open redirect, rate limit and generic response, HTTPS only, tailored
CSP, **render as text (no innerHTML of input)**, minimal dependencies and permissions, no
secrets in logs, rotate/revoke, RLS/API tests. The site owner gets an admin account
separate from the learning account, with Hebrew instructions.

Password recovery: Supabase SMTP + dedicated Gmail with an app password, not the
client's personal account. Check Google 2FA and app-password support; do not show a
recovery button before a real test. Expired/used link screen with resend. Backup: logical
export of data/schema and permissions; Auth/settings/secrets runbook separately; a plain
CLI dump may not contain all auth/config. Restore test on a separate Free environment.
Encryption keys backed up separately under the owner's control.

Retention (Q05a): `expires_at = created_at + 30×24h` UTC; every read/write/grading
checks expiry server-side even if cron is late; idempotent cleanup deletes text and
reconstructing outputs; cleanup failure is an operational fault, not an allowed
extension; clean before resuming a suspended system; exclude raw text from long-term
backups; re-apply deletions before using a restored backup.

Push: manifest + HTTPS + service worker, subscribe only with permission, real Android.
Cron checks local date/time and plan not completed, claims the reminder row atomically,
re-checks before dispatch, sends once to approved target devices, deactivates invalid
endpoints, bounded retries within a time window, no late-night reminder. `sent` is not
`delivered`. Test closed site, locked phone, denied, battery saver, offline, DST,
completion near sending, time change. No messages on a completed day. If a given
Android/Chrome cannot receive push, notify and fix; do not switch to email without
approval.

### 6.7 Practical developer test plan (not run)

- **G0** before committing to a stack: free accounts, API availability, models, email
  access, licences and terms, a short Worker CPU prototype, execution times and quota;
  dashboard and version documented. No AI-dependent features before G1.
- **G1** content and evaluation: benchmark per §6.5, licence and content checks,
  controlled samples per question type, Piper voice QA, exam-profile definition;
  professional rubric approval. On failure, never bypass with closed answers.
- **G2** database and security: auth recovery, RLS negative tests, secrets scan,
  idempotency, multi-device conflict, local/server clock, backup restore incl. pause.
  No real data before G2.
- **G3** learning engine: unit/state tests for every transition, false confidence,
  delayed time gates, 24/72h, no duplicates, exercise invalidation, backlog, Q01–Q03 and
  Q06 rules, 90-day synthetic workload. Tests prove rules, not pedagogy.
- **G4** content/game/UI: all screens at 360px and desktop, accessibility, resume, audio
  pack, QA per item, exercise variety, no outside knowledge, locked story chapters,
  prototype approval; no demo with fixed numbers in place of real state.
- **G5** simulations and operations: sections, time, no carry, pause invalidation,
  device, exposure leakage, no official score, official change source, push on Android,
  6-hour workload, quota exhaustion, restore, 30-day TTL boundaries, pending grading
  expiry, backlog simulation selection. Export a PASS/FAIL/BLOCKED test report with
  evidence links. Any material open B or Q prevents handover.

### 6.8 0.5 refinement

VALIDATION_PROTOCOL details quality gates, sample, benchmark budget and a temporary KV
TTL scenario. The `raw_answers` table above is an original candidate only: if KV is
chosen, the DB keeps reference+metadata only. Status `NOT_RUN` for every live test. No
stateful AI service, logging or caching of personal content without checking terms.
