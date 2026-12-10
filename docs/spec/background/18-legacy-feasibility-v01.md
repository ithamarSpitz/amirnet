# Background part 18 — Legacy feasibility annex v0.1 (historical, not binding on conflict)

Source: SPEC v0.11 Part 18 (`LEGACY_FEASIBILITY_0.1.md`, 6 Dec 2026) and the merge
integrity table. **Historical; the active parts win on any conflict.** Condensed
translation; the component table, acceptance matrix and sources are kept in full.

## 1. Status

Complements the product requirements the client approved in conversation; planning only.
No cloud services, no keyed APIs, no end-to-end test. Purpose: avoid non-free solutions,
define component contracts, give the developer acceptance criteria and stop gates.
Statuses D/E/T/B as in part 00. A free service can change; no promise of permanent
availability.

## 2. Approved constraints (restated)

Single learner; responsive site for desktop and Android; internet required; home-screen
install allowed. Zero operating cost, no trial/paid upgrade, no always-on home computer;
uploading content pre-generated in a terminal is allowed; no ChatGPT subscription at use
time. Email+password sign-in; email-only recovery link; the client can reactivate a
paused project in an external admin console with Hebrew instructions. Target 134+;
exam Feb–Mar 2027; ~1 h/day until end of January then up to 6 h; fatigue question;
selectable fixed simulation day. Journal and fixed story are the reward; cheerful
country colours, realistic photos, illustrated guide; no non-English puzzles; long
adventure per country with short tasks, mid-task save, revisit open chapters. All relevant
senses at first exposure; guessing is not evidence; short explanations; targeted
translation after an attempt; personal dictionary and grammar notebook; no automatic
allocation of random words. Verified mastery of all mandatory units and skills incl.
delayed checks before moving country; opened chapters never re-locked; forgotten =
mandatory review; same-country material during waiting. Previous plan first, then
accumulated reviews before new allocation; after the plan, existing material only;
weekly reports; phone reminder at the chosen time only if not completed. Unlimited
listening, transcript only on difficulty; writing sentence→paragraph→essay; error
explanation, self-correction, model comparison. Free AI allowed for sending answers without
identifying info; if undecided, a reliable alternative for the same skill; immediate
basic feedback and later deep check when quota runs out. Weekly full simulation with error
analysis; phone simulation is practice; interrupted-and-resumed simulation saved but not
counted. Estimated score only with reliable calibration. Exam requirement updates after
an official source, impact and explicit approval.

## 3. Infrastructure and costs (proposal)

| Component | Plan | Status / limit |
|---|---|---|
| Frontend | Cloudflare Pages, pages.dev, HTTPS; JS/TS | D: 20,000 files, 25 MiB/file, 500 builds/month on Free [S1] |
| DB/Auth | Supabase Free, PostgreSQL, RLS | D: 500 MB DB, 5 GB egress, 5 GB cached, 1 GB storage; pause after inactivity [S2] |
| AI API | Cloudflare Worker with Workers AI binding | D: 100,000 req/day, 10 ms CPU/request, 128 MB RAM [S3] |
| AI models | provider adapter; GPT-OSS 120B/20B candidates, GLM-4.7-flash backup | D: 10,000 neurons/day; T/B: Free access and Hebrew/English quality [S4, S5] |
| Email | dedicated Gmail SMTP, app password server-side | D: Supabase/Google docs; T/B: recovery email arrives [S6, S7] |
| Backup | Supabase CLI dump on a schedule, encrypted copies outside the project | D: provider recommendation for Free; T/B: real restore; GitHub Actions candidate [S8, S9] |
| Reminders | Supabase Cron + Edge Function or an equivalent free scheduler; Web Push, VAPID, service worker | D: protocol; T: real Android delivery [S10] |
| Spaced repetition | **ts-fsrs**, pinned version | D: MIT; check Node version [S11] |
| Audio | **Piper**, FFmpeg at content-build time | D: local engine; T: per-voice licence and quality [S12] |
| Images | approved local files from **Wikimedia Commons**, source and attribution | E: per-asset licence check |

Internal budgets: DB target 300 MB (alert 350, act before 400); DB egress ≤2 GB/month,
images/audio never through Supabase, load content per task; Pages ≤16,000 files, ≤20 MiB
per file — 3,766 words × 4 clips = 15,064 files, so packed audio segments with an offsets
index are needed; no paid R2. AI 8,000 neurons/day internal (2,000 margin). GitHub Free
artifacts 500 MB: daily 50 MB × 30 = 1.5 GB is too much → rotation by real volume; budget
must hard-stop paid use; no personal data in a public repo.

## 4. Data contracts and sync

Logical tables (not DDL): profile/settings; content_version; word/sense; skill;
country/chapter/mission; question_version; attempts; memory_state (per sense+knowledge
type); mastery_evidence; daily_plan/items; unlocks; simulations/sections; grading_jobs;
push_subscriptions; reminder_log; weekly_reports; exam_profile/approval; backup_metadata.
Original public content is static and versioned; personal results in the DB; no personal
data in the static bundle. Stable id per content item; new version when question or key
changes; attempt event with unique id, server timestamp, device/session, task, content
version, aid state, result and decision; a doubly-sent answer counts once; atomic DB
transactions for mastery update and chapter unlock; RLS; service role and SMTP/VAPID
secrets server-side only; JWT and permission check on every API. Two devices:
plan revision, no overwrite of a newer version, duplicate attempt gets the same receipt;
frequent draft saves with clear save state; no success shown before save confirmation.
UTC for events, Asia/Jerusalem for the study day and reminders; exam clock by deadline,
not `setInterval` alone; refresh does not reset time. Supabase reactivation by the
project owner; a static screen with Hebrew instructions that does not depend on the paused
DB [S13].

## 5–6. Learning algorithm and content pool (as in active §4–§5)

FSRS schedules; an independent evidence mechanism decides mastery; 0.90 desired retention
is a starting value [S14]. States unseen → exposed → learning → initial_evidence →
delayed_due → verified; failure after verified → relearning_required. Day plan: (1)
previous-plan remainder; (2) due checks/reviews by urgency; (3) relevant mandatory tasks;
(4) new material only with no backlog; (5) extra practice of allocated material. NGSL 1.2
(2,809) and NAWL 1.2 (957) base lists, not official [S16]; Kaikki is a machine-extracted
dictionary source, not ready-made quality Hebrew translations [S17]. Release blockers:
missing mandatory content, non-unique key, unclear licence, wrong audio, insufficient
distinct contexts. Practice and test banks separated; original exams only per NITE terms
[S18].

## 7. Open-answer evaluation (feasibility gate)

Server receives answer, exercise id and rubric only. Deterministic checks for
spelling/length/defined answers. AI returns structured correct/incorrect/uncertain,
evidence spans, error categories, `feedback_he`, corrections, rubric and model version;
bad output, invented quotes, errors or uncertainty are never the learner's fault; the
answer is untrusted data. Gold set ≥300 varied samples proposed (not sufficient per
category); FA ≤2% / FR ≤5% proposals. Queue: pending → processing →
completed/uncertain/retry_wait; 429/3036 wait for quota; 403/5035 model not free → switch
only to a QA-passed model; outage → basic feedback and save. MCQ never substitutes for
approving free writing.

## 8. Simulation structure and readiness (as in active §2.1, §8)

Core 4,4,5,3,3,4 questions / 4,4,15,6,6,4 minutes (23 q, 39 min) plus two experimental
sections or 12-minute writing [S20]; read-aloud from 19 Apr 2026 is separate from listening
[S21]. Proposed inventory for 20 simulations (≥460 core questions and 20 reading passages on
a single path). Ceilings 224 h (to 28 Feb) / 410 h (to 31 Mar) counting from 7 Dec.

## 9. Developer acceptance matrix (historical)

| ID | Scenario | Success condition | Gate |
|---|---|---|---|
| F01 | Free accounts only, no active payment method/upgrade | settings proven, overage blocked, current quotas checked | before building |
| F02 | One call to a candidate model + 6-hour day load | valid answer, latency/usage measured, 429/403 handled | before AI dependence |
| F03 | Answer-evaluation benchmark | results per §7 and failures documented | before AI approval |
| F04 | Password reset on the learner account | link arrives, single-use, expiry handled; no account disclosure | before handover |
| F05 | Project/backup restore | restore tables, Auth, permissions, settings and progress in a test environment | before handover |
| F06 | Unauthorised access attempt | DB/API expose no data, no secrets in the bundle | before handover |
| F07 | Device switch and refresh | no loss/duplication of attempts or double unlock | before handover |
| F08 | Exercise with a hint or guess | no verifying evidence created | before handover |
| F09 | Check before due / device clock change | no early country unlock; server time decides | before handover |
| F10 | Word forgotten after passing | mandatory review; opened chapters stay | before handover |
| F11 | Yesterday's tasks and pending reviews | old plan completed first; then reviews before new allocation | before handover |
| F12 | AI out of quota or ambiguous answer | answer saved, basic feedback, queue or reliable alternative; no false fail/pass | before handover |
| F13 | Android reminder with the site closed | notification at the set time on a connected, permitted device; not after completion; no duplicates | before handover |
| F14 | DST / midnight | day and reminder correct | before handover |
| F15 | Simulation with refresh/stop/phone | time not reset, correct validity, no return to a closed section | before handover |
| F16 | Exam version change | source, impact, approval, history kept; no automatic switch | before handover |
| F17 | Missing or wrong content/audio | safe path, item not a learning failure, QA before release | before handover |
| F18 | Final build check | files, size, licences, Android/PC performance, keyboard and RTL/LTR, readable text in every colour scheme | before handover |

## 10. Unresolved (historical)

No live measurement of AI quality, quota, availability, SMTP, push, backup and restore;
word/sense/translation/voice/asset inventory not selected; exam date and 2027 profile
unknown (speaking possibly); NITE announcement monitoring is a proposal; zero development
faults cannot be guaranteed.

## Sources checked 6 Dec 2026

- S1 https://developers.cloudflare.com/pages/platform/limits/
- S2 https://supabase.com/pricing
- S3 https://developers.cloudflare.com/workers/platform/limits/
- S4 https://developers.cloudflare.com/workers-ai/platform/pricing/
- S5 https://developers.cloudflare.com/workers-ai/platform/errors/ ; https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
- S6 https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/kb/troubleshooting/using-google-smtp-with-supabase-custom-smtp-ZZzU4Y
- S7 https://support.google.com/accounts/answer/185833
- S8 https://supabase.com/docs/guides/platform/backups
- S9 https://docs.github.com/en/actions/reference/limits ; https://docs.github.com/en/billing/how-tos/set-up-budgets
- S10 https://developer.mozilla.org/en-US/docs/Web/API/Push_API ; https://supabase.com/docs/guides/functions/limits
- S11 https://github.com/open-spaced-repetition/ts-fsrs
- S12 https://github.com/OHF-Voice/piper1-gpl ; https://huggingface.co/rhasspy/piper-voices
- S13 https://supabase.com/docs/guides/platform/free-project-pausing
- S14 https://docs.ankiweb.net/deck-options.html
- S15 https://doi.org/10.1177/13621688211053525 ; https://doi.org/10.20806/KATEJOURNAL.30.0_139 ; https://doi.org/10.1017/s0272263116000280 ; https://doi.org/10.1111/lang.12553
- S16 https://www.newgeneralservicelist.com/new-general-service-list ; https://www.newgeneralservicelist.com/new-academic-word-list
- S17 https://kaikki.org/dictionary/English/index.html
- S18 https://www.nite.org.il/using-practice-tests/
- S19 https://developers.cloudflare.com/workers-ai/platform/data-usage/
- S20 https://www.nite.org.il/other-tests/amirnet/tips/ ; https://www.nite.org.il/other-tests/amirnet/faq/
- S21 https://www.nite.org.il/news/notice-260326/

## Merge integrity (SHA-256 of v0.5 source files)

| File | SHA-256 |
|---|---|
| `SPEC.md` | `bca50012373182c3e54856f07a6ba639a6989b26a3b9076d6ceb6af06972625a` |
| `REQUIREMENTS.md` | `5bb5ef1c55e3076417c9dc07e293c46c0c7594e61807499711c186dd1f405c77` |
| `LEARNING_PROTOCOL.md` | `a3880fe7f229d957d04520d6dfe9ede31ff728f42d448af85a699b93dd517fec` |
| `CONTENT_QA.md` | `8b73e1506893ebb6cb1ff68c9681c4774ef50c0a78b0cb613cdd47b6bdd1b503` |
| `STORY_AND_UX.md` | `f7a5bfdc24be3b0707c12019469c03f45abdfca5c73c867c4dae6839fae39336` |
| `OPERATIONS.md` | `2ba0de39abf714f73a822bd6192d965786c53a416001601c0aba947a89582b2b` |
| `VALIDATION_PROTOCOL.md` | `e4dd215a6549427400aa83f81a0210fbd5113f8d25f371a5193dfd40ca20c6bb` |
| `RESEARCH.md` | `e02dc9338b75b8e91089c2c2fd6248e55629cb7abd8df0f87fce8535edd1eea2` |
| `REVIEW.md` | `08196743cf2a43ed1cb8dff495eb9653e170b518ff1e4b0d2cb1987aab776d8a` |
| `exam_audit.csv` | `083dc79b69dc2e7021e4f34a644cf2319305d961ac492a08279f5a4695bed2cd` |
| `capacity_scenarios.csv` | `290361359b39d2bd24659872e137bcda9fbd403eb7a320057e9b4a5528dd230e` |
| `gate_comparison.csv` | `f4ede95c99d725d15b9d863f72ad1bd0dff22ebb62b371b5f204a8b565012996` |
| `capacity_envelope.csv` | `51292579d804a197381b90f07012150cf12745c2074ead2a4102491e9aff8530` |
| `research_model.py` | `28a04b0ef580d4a1cb4acf8246cac907b60c44549378a859f14c45ae307b4f9a` |
| `gate_research.py` | `eea724f18642661b8cb9347b27055a1bb96c4a28bbc122658baf53c8498c7c5c` |
| `capacity_envelope.py` | `b5eb2681331ceccd4f8fb90bd30f634979abed97aab63e67e7157534218d4284` |
| `prototype.html` | `b0c4de0ff6a5a0229c903acbc646293a18ebfc3a61e1b4a5f6c22559a49ee11e` |
| `LEGACY_FEASIBILITY_0.1.md` | `57c7723e27f2a39552b21d8573c2f442faa35d4d7b558395f03c5263ca7bd1c1` |
