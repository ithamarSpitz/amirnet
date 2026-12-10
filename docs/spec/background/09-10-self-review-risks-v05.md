# Background parts 09–10 — Self-review, risk register and exam-analysis data (v0.5)

Source: SPEC v0.11 Appendix B, Part 09 (`REVIEW.md`) and Part 10 (`exam_audit.csv`).
**Background only.**

## Part 09 — Self-review, open decisions and delivery plan

### 9.1 Done in that round

Opened doc 0.1, prototype 0.2 and the practice ZIP; wrote a main spec consolidating
product decisions; analysed section counts/duplicates/item types locally with aggregate
data only; ran 480 synthetic research-model runs (24 scenarios) and found a strict gate a
possible bottleneck; re-checked NITE, Cloudflare, Supabase and learning-research sources
(not every service on a live account); wrote data contracts, algorithms, screen spec, ten
game templates, requirements matrix, tests and stop gates; internal review only.

### 9.2 Client decisions received 6 Dec 2026

| Q | Decision | Status |
|---|---|---|
| Q01 | Yesterday's plan comes first, even if the simulation is postponed | A |
| Q02 | In the service period, exceeding an hour is allowed on simulation day only | A |
| Q03 | Pass after all words passed valid checks; forgetting returns to mandatory practice and does not block by itself | A |
| Q04 | Manual update acceptable if no free reliable automation is found, subject to client approval | A |
| Q05/Q05a | Keep results and feedback long-term and delete answer text after 30 days | A |
| Q06 | The system decides how to handle accumulated simulations by progress and time to exam | A; proposed algorithm E |

Exam date, simulation day and reminder time are set in the UI. Final country route, pool
size or real study times are not set without diagnosis and content data. Speaking is
required only if the relevant exam structure includes it. Professional choices such as a
library or DB table are not client questions.

### 9.3 Risk register and edge cases

| ID | Situation | Planned action | Blocker / owner |
|---|---|---|---|
| R01 | A single word stuck or repeated failure within a country | adapt template, local tasks; no gate change without approval | G3, approved gate |
| R02 | More senses than expected | tag every sense, compute load per sense not lemma | content, developer |
| R03 | An answer looks correct but was a guess | confidence + recall + spacing, no wrong evidence | learning engine |
| R04 | A correct answer unknown to the dictionary | uncertain, equivalent alternative, no automatic rejection | QA/AI |
| R05 | AI accepts a wrong answer, or two checkers disagree | gold, rubric, uncertain, uncertainty review | B before AI |
| R06 | No free model passes QA | equivalent fallback if exists; else B; no payment | B |
| R07 | Model moved to Paid or changed | disable, versioned adapter, re-run QA | B until alternative |
| R08 | 10 ms Worker CPU insufficient | measure, move to DB/build/Edge with re-verification | B |
| R09 | AI quota exhausted mid-essay | save, basic feedback, retry window, no gate until reliable check | G1/G5 |
| R10 | Identifying details / injection in text | filtering, no raw logs, schema validation | B privacy |
| R11 | DB grows / backup exceeds | quotas, compression, rotation, agreed retention | B — verify 30-day TTL and backup |
| R12 | Supabase paused or credentials expired | static screen, Hebrew reactivation guide, tested restore | G2 |
| R13 | Gmail app password revoked | account-owner runbook, recovery test; no other way without approval | B auth |
| R14 | Reminder missing / duplicate / near completion | device/permission checks, idempotency, window, no SLA | G5 |
| R15 | Two devices send the same attempt | unique id, transactions, revision; no double unlock | G2/G3 |
| R16 | Disconnect mid-writing/game | temporary draft, resume, server confirmation; no offline learning | G2/G4 |
| R17 | Device time change / DST | UTC and Asia/Jerusalem, server deadlines | G3/G5 |
| R18 | Simulation expires during refresh | deadline not reset; transition/invalidity per state | G5 |
| R19 | Simulation on phone or a previously exposed question | practice only, unexposed bank, no misleading readiness | G5 |
| R20 | Question inventory insufficient for next week | inventory measure and alert, approved original content, no hidden reuse | B content |
| R21 | Wrong exercise/key already learned | withdraw version; invalidate defective evidence; never lock achievements | G3/G4 |
| R22 | Text/audio mismatch, homograph | audio/context QA, withdraw item; not a learning failure | B content |
| R23 | Asset or voice without licence | block the build until a licensed replacement | B |
| R24 | Exam change before the date | version + approval; missing content = no readiness for the new profile | G5/B content |
| R25 | Forecast model reports exemption from percentages | no score without calibration; only pace range and measures | B if shown |
| R26 | Missing study days or hour overload | previous plan remainder first, then due; no new allocation; weekly forecast | G3 |
| R27 | Simulation day conflicts with previous plan or hour limit | previous plan first; postpone, don't shorten; hour overrun only on simulation day in the service period | G3/G5 |
| R28 | Country colour / theme switch enables skipping | theme is display only, gate server-side | G4 |
| R29 | Low contrast / phone overflow | accessibility QA, RTL/LTR, untruncated text | G4 |
| R30 | Academic content depends on prior knowledge or riddles | questions solvable from the passage; pedagogical QA | G1/G4 |
| R31 | A free service changes / requires payment method | update provider map, block paid service, verified fallback | B |
| R32 | Moving to a new exam profile requires speaking | separate rubric and feasibility; transcription is not a score | B conditional |
| R33 | All countries delayed by huge manual content | full manifest, QA stage inventory, resource estimate; no promise of zero labour cost | B content |
| R34 | Loss of encryption key files / admin account | ownership and restore instructions, separate key backup, restore drill | G2 |
| R35 | Chapter done but an AI check pending | show pending, parallel alternative task only if reliable | G3 |
| R36 | 30-day expiry while waiting for a check or backup restore | block read and send, delete, minimised feedback, equivalent alternative without failure; restore never revives text | G2/G5 |
| R37 | Two or more simulations accumulated | decide by evidence, capacity and date; record deferral/skip, no fake completion; analysis before another test | G3/G5 |
| R38 | Suspension prevents deletion on day 30 | Q07, KV TTL candidate, restore and retention tests | B |
| R39 | Content QA needs hundreds of hours | measure a time sample, inventory plan, no readiness claim without QA | B content |
| R40 | Related gold items or exposed holdout | separate families, CI, re-run on new model/version | G1 |
| R41 | Misleading colour scheme or UI fault | storyboard and state acceptance, Q08 approval | G4 |
| R42 | Audio/sense inventory larger than estimated | measure per sense and check build/files/licences | G1/G4 |

### 9.4 Development plan for specification purposes

| Future stage | Input | Required output | Exit condition |
|---|---|---|---|
| 0 Spec approval | 0.4 documents, external review | decided requirements and Qs, classified risks | approval; no hidden product assumption |
| 1 Isolated feasibility trials | sources, Free accounts, gold, test corpus | evidence for API, AI quality, CPU, SMTP, push, licensing | G0/G1, no payment |
| 2 Foundation | data contracts, auth flows | DB/RLS, backup, progress, deterministic transactions | G2 |
| 3 Learning engine | verified sample content, agreed thresholds | states, scheduler, diagnostics, mastery tests | G3; capacity and gate conditions |
| 4 Content and UI | engine, games spec, approved UI | full content bank, stories, games, dictionary, grammar | G4, no missing item |
| 5 Simulations and reports | separate bank, exam profile | simulations, readiness, reminders and changes | G5 |
| 6 Handover | all test evidence, account ownership | Hebrew user/operation guides, code and docs | client approves, all B closed |

At every stage the developer delivers a version, test list, results, blockers and a fix
proposal. Nothing is "ready" when only a demo was tested.

### 9.5–9.6 Improvement status and review preparation (historical)

Fifteen proposed improvements were tracked (independent review, exam analysis,
pedagogical research, capacity simulation, requirements matrix, edge cases, algorithms,
content pool, loads, provider alternatives, diagrams, prototype, games and story,
development plan, acceptance tests) — most "done as design, not verified". The 0.5
internal review fixed: simulation opening by diagnosis instead of medium level; a
contradiction between 3 evidence families and 4 separate checks; undefined QA budget;
point CI vs coverage; TTL and cron not working during suspension (→ Q07, later decided).

## Part 10 — Exam analysis data (`exam_audit.csv`, historical)

Aggregate structure only (no question text). Section type names translated.

| exam | section | type | minutes | items | mcq | typed | duplicate | passage_tokens |
|---|---|---|---|---|---|---|---|---|
| 1 | 1 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 1 | 2 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 1 | 3 | reading passage with questions | 15 | 5 | 5 | 0 | False | 254 |
| 1 | 4 | restatement | 6 | 3 | 3 | 0 | False | 0 |
| 1 | 5 | restatement | 6 | 3 | 3 | 0 | False | 0 |
| 1 | 6 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 1 | 7 | lecture or conversation questions | 7 | 5 | 5 | 0 | False | 0 |
| 1 | 8 | grammar in context | 4 | 4 | 4 | 0 | False | 0 |
| 2 | 1 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 2 | 2 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 2 | 3 | reading passage with questions | 15 | 5 | 5 | 0 | False | 298 |
| 2 | 4 | restatement | 6 | 3 | 3 | 0 | False | 0 |
| 2 | 5 | restatement | 6 | 3 | 3 | 0 | False | 0 |
| 2 | 6 | sentence completion | 4 | 4 | 4 | 0 | False | 0 |
| 2 | 7 | listening completion | 4 | 4 | 4 | 0 | False | 0 |
| 2 | 8 | word formation | 3 | 4 | 0 | 4 | False | 0 |
| 3 | 1 | sentence completion | 4 | 4 | 4 | 0 | True | 0 |
| 3 | 2 | sentence completion | 4 | 4 | 4 | 0 | True | 0 |
| 3 | 3 | reading passage with questions | 15 | 5 | 5 | 0 | True | 254 |
| 3 | 4 | restatement | 6 | 3 | 3 | 0 | True | 0 |
| 3 | 5 | restatement | 6 | 3 | 3 | 0 | True | 0 |
| 3 | 6 | sentence completion | 4 | 4 | 4 | 0 | True | 0 |
| 3 | 7 | writing task | 12 | 1 | 0 | 0 | False | 0 |
