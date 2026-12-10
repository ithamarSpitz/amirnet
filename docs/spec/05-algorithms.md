# 05 — Algorithms and binding conditions

Source: SPEC v0.11 §5, §5.1–§5.4.

## §5.1 Evidence and memory model

- Base unit: `sense_id + required_evidence_type`.
- Separate actually proven knowledge from the FSRS forecast of recall probability.
  **FSRS (pinned library) is for scheduling only; the mastery requirement is
  orthogonal.** Desired retention 0.90 is a proposed starting point per Anki docs —
  not a 90% pass threshold and not a promise.
- Evidence carries content version, question family id, server date, aid, activity
  type, result and confidence where required.
- An exercise can measure several targets, but evidence is recorded for each target
  actually checked; never grant mastery to every word appearing in a sentence.

States:

```mermaid
stateDiagram-v2
  [*] --> Unseen
  Unseen --> Exposed: exposure
  Exposed --> Learning: practice
  Learning --> InitialEvidence: independent evidence
  InitialEvidence --> DelayedDue: time window
  DelayedDue --> Verified: delayed independent checks
  DelayedDue --> Learning: failure / guess
  Verified --> Relearning: verified recall failure
  Relearning --> InitialEvidence: correction and new evidence
```

- `uncertain`, `pending`, `invalid_item`, `assisted` are **attempt outcomes, not
  mastery states.** Without a decision, do not change state to mastery/failure and do
  not mark FSRS as failed.
- A reported guess, even if correct, is not verifying evidence. Confidence is asked
  only in diagnosis and mastery checks, before the answer is revealed. Self-confidence
  does not prove knowledge.
- A hint, dictionary, translation, transcript or example that revealed the target
  disqualifies the attempt as mastery evidence.
- Completion without options, or independent translation, requires an acceptable key
  or reliable check; without a decision, an equivalent alternative.

**E — candidate parameters for professional discussion:**

- Per sense: at least one successful independent recall and comprehension in a new
  context, in a separate item family; **two delayed checks on different days, ≥24
  hours after the later of the two valid initial evidences, and ≥72 hours after the
  first delayed-check attempt recognised as valid.**
- Where spelling or audio is mandatory, matching independent evidence.
- Initial mastery does not unlock a country.
- After a verified material failure, the relevant knowledge unit returns to
  correction and new evidence is required; other senses are not cancelled without
  reason.
- Memory is computed by FSRS; never mark Hard for a wrong attempt (Again on failure).
  The confidence→FSRS mapping must be documented and run on sample history; with no
  real recall, no positive event is fed.
- A delayed review already scheduled does not rely on the device clock.
- Two identical exercises, a duplicate result, an exposed question, or a memorised
  test bank are not independent evidence.

**Non-vocabulary skills (E):** a cluster of at least 5 fresh items where relevant;
proposed success 4/5 on two different occasions, with a check for recurring errors of
an essential rule. Reading: at least two separate passages, not just two questions
from the same passage. Listening: separate passages. Writing: two original tasks
meeting a QA-approved rubric, not an automatic percentage threshold. Proposed time
thresholds from the exam structure (1 minute per completion question, 2 minutes per
restatement question, 15 minutes for a passage with 5 questions), but time alone is
not knowledge. Each stage's requirements must be calibrated against the material and
shown not to create an unreasonable blocker. These are proposed parameters, not NITE
thresholds. Every version change is documented, never silently lowers a mandatory
requirement, and never harms achievements already unlocked.

## §5.2 Country gate — rule approved in 0.3

**A:** all mandatory units — every word sense, grammar and skills of the stage, and
story tasks — must be checked; delayed checks are a condition for unlocking. A word
forgotten after passing returns to mandatory practice, **without re-locking.** Unlock
history is append-only. No skipping, no hint that allows passing, no temporary unlock
without approval. When waiting is required, show what is missing and the check date;
additional tasks in the same country, reviews and simulations per plan.

**A — Q03 decided:**

- Each word needs at least one valid completion of all mandatory evidence for all
  relevant senses, including delayed checks. **Not all words need to be `verified`
  simultaneously at the moment of passing.**
- Forgetting after verification (even before passing) returns the word to mandatory
  practice but does not cancel historical gate eligibility. A word that never
  completed the checks still blocks.
- Grammar, mandatory-skill and story-task conditions are unchanged.
- Evidence later found wrong because of a defective item, duplicate or unreliable
  checker is not valid and is not included in `ever_verified` for a gate not yet
  opened; achievements already unlocked are not re-locked.
- Proposal: compute `ever_verified_valid` from valid evidence history and the
  mandatory specification of the version, not from a timestamp alone.
- Country unlock is separate from new-word allocation: accumulated reviews stay
  mandatory before allocating new material, except the approved previous-plan order.
- The report separates "verified at least once", "currently mastered" and "need
  correction".
- Country size and unit counts still require planning and capacity. The comparative
  research in RESEARCH is not a personal forecast.

## §5.3 Daily planning — design pseudo-code

```
start_day(user, local_date):
  load settings, prior learner-action tasks, pending grading jobs, due reviews, mastery checks, exam profile
  ask fatigue, choose session lengths; record local_date and server timestamp
  if unfinished_prior_learner_action: resume exact task order, no additional new allocation
  if prior_learner_action remains unfinished: persist pending simulation, no new simulation today
  if prior_learner_action completed and scheduled_or_deferred_sim_due:
    evaluate simulation backlog using progress, exam horizon, available time and fresh bank
    if selected: schedule special simulation day
    else: persist deferral or skipped status with reason
    # service period: allow >60 min only for full simulation and error analysis
  after prior_learner_action finished: select due obligations (including forgotten prior-stage words and matured assigned checks)
  # E: stable order by due_at, then evidence-window urgency, then task_id; protect clean windows
  if overdue backlog remains: do not allocate any unassigned new units or skill lessons
  else: allocate required skill work and new units within current country only if review capacity permits
  # a server-only pending job is not unfinished learner action; no new country until verified
  plan estimates include breaks separately from active learning time
  persist immutable task ids/order + version; show short teacher summary
  if all assigned tasks done: optional review/practice of already assigned material only
```

- Unit selection: first due date, missing mandatory material, frequency and
  importance, personal difficulty and available capacity. **FSRS alone does not plan
  the daily plan.**
- Work measure: median actual time per activity and a conservative percentile — not an
  overall mean polluted by mistakes/network.
- Proposal: 7-day load forecast; if expected remaining time for reviews and mandatory
  skills is insufficient, allocate no more words.
- Never silently change yesterday's plan to meet the budget. If a task is longer than
  the daily time, the unit is stoppable and saved; a full test is never shortened.

**Stubborn word:** by error type choose another context / association / collocations /
contrasting meaning / morphological breakdown where correct / read-aloud. **E:** after
two mistakes in one family, switch template; after three separate recall failures,
focused expansion; after independent success, schedule a delayed check — never force
it through the same question. The algorithm compares delayed successes per method,
not game speed only, and does not infer causality from a small sample. When exercise
inventory is missing — a content blocker, not a learning failure. The weekly report
shows pace and schedule, prioritisation options or exam postponement if there is a
gap; no automatic postponement. Do not record "medical fatigue" or any health
diagnosis.

**E/B11 task kinds (distinct):** `prior_learner_action`, `due_review`,
`matured_assigned_check`, `assigned_replacement`, `unassigned_new_skill`,
`unassigned_new_sense`, `server_only_pending`, `simulation_obligation`,
`optional_existing_practice`.

- A matured check is an existing obligation, not new knowledge allocation.
- Replacing a defective task keeps lineage, age and replacement reason; no failure is
  attributed to the learner.
- An active debt prevents allocating a new unit, not performing an existing check
  obligation.
- 10-minute example: no work from yesterday, 60-minute review debt and a matured check;
  choose only existing obligations in canonical order while protecting a clean window;
  no new words/lesson. If a clean window is impossible, record the reason.
- Active minutes, breaks and technical waiting are measured separately; six hours is a
  daily time ceiling; planning breaks within the availability window is an E
  candidate. Server waiting never counts as learning time.

## §5.4 Evidence, timing and transfer contract

- Candidate model **E:** at least 24 hours after the later of the two valid initial
  evidences (recall and independent context), at least 72 hours after the first
  delayed attempt recognised as valid. **The anchor is the server recall/submission
  time, not the AI decision time.** These windows are calibration proposals only, not
  research proving 100% retention.
- Example: two evidences Mon 09:00 and 17:00 → a check Tue 09:01 is early; Tue 17:00 is
  a candidate; the second on Thu 17:00.
- Separate local logical days from elapsed UTC hours; DST never shortens a gap.
- Targeted solution exposure for the sense — including a dictionary or transcript that
  reveals it — within 12 hours before a verification check rejects that check (E).
  Incidental reading that does not reveal the solution is not necessarily a hint.
- Reserve a clean check window before a revealing review; do not block for long via
  artificial exposures. If no suitable window exists, record a blocker and choose
  another activity.
- A multi-sense event grants evidence only to senses explicitly measured.
- Confidence collected only in diagnosis/mastery; a correct guess is not evidence;
  self-report is never sole evidence. Never change an approved threshold.
- Valid passing history is kept even when current knowledge dropped; disqualified
  evidence is not a new achievement, and an already-opened gate is not closed due to a
  correction.

**Time contract:** `presented_at, submitted_at, graded_at, eligible_at, family_id,
sense_id, aid_events, confidence, grading_version, opportunity_id`.

- Evidence is confirmed only after a valid decision, but memory order follows
  `submitted_at` with a server tie-break. A late-arriving old decision does not turn a
  nearby attempt into a delayed check.
- Replay from the canonical event chain if a decision was delayed or an item withdrawn;
  never count FSRS twice. Pending/uncertain/technical_error update neither mastery nor
  memory rating.

**Transfer measurement:** grammar in a mixed task without naming the rule; reading on a
new topic; restatement preserving quantification and negation; listening in a new
voice without transcript; writing on a new topic after feedback; vocabulary in
context with different cues. Separate measures for training, transfer, aid and time.
Do not extend tasks beyond the plan without approval.

**E/B08 offline drafts:** a draft restored after disconnection is not evidence of
recall time. Only a valid online opportunity, an enforceable submission time and a
clean aid history can earn evidence; never backdate by client clock. If the solution
was shown on another device or the deadline passed, the draft is kept where allowed
but a fresh equivalent task is required. **The exposure log is shared across all
devices**, including targeted glosses in reading, feedback, transcripts and story
scenes. Exposure is not allocation of a word to the plan. A player error is not a
linguistic response time. Two listens alone are not a sign of difficulty; transcript
policy in learning needs calibration, and there is no learning transcript in a test.
