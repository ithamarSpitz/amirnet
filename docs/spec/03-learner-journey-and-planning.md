# 03 — Learner journey and planning while blocked

Source: SPEC v0.11 §3, §3.1, §3.2, §3.3 (incl. "Planning and delay forecast — Q10").

## §3.1 Sign-in and diagnosis

- The account is created in advance; there is no public registration.
- A valid sign-in leads to `setup` state if setup is not complete. "Forgot password"
  link; a generic message that does not reveal whether an account exists.
- At start: exam date if known, reminder time and simulation day (**no silent
  default**), display of the target.
- The initial diagnosis combines AmirNet-style exercises and games; the system
  identifies weakness patterns by skill and difficulty.
- Do not infer from a small sample that a specific word is known. Any word proposed
  for skipping needs item-level evidence and repeated recall days later.
- A confidence question in diagnosis before revealing the solution
  (knew / hesitated / guessed).
- After the initial diagnosis the story begins; late diagnosis happens in the first
  country.
- The system shows a diagnosis report, a plan and a range forecast; missing
  information is marked "not yet measured".
- Do not repeat diagnosis questions as proof of independence.

**E:** initial diagnosis up to about 45–60 minutes, or resumable units; a separate
pool of levels 1–3 (internal scale, not equivalent to a score). For each type, a
sample of at least 5 fresh diagnosis items where possible, with uncertainty reported;
skill mastery is never decided from a total of 5. When diagnosis time is limited,
priority goes to core, grammar and vocabulary familiarity, with the rest completed
later. The actual item count is set after a content-and-capacity trial, not from the
practice-exam data alone.

## §3.2 Daily experience

- Returning sign-in → short fatigue question (alert / normal / a bit tired / very
  tired) → short explanation from the guide about the plan → next task automatically.
- Do not ask the learner to justify each activity choice.
- **Fatigue changes unit size, breaks and internal order — not the mastery threshold.**
- Until end of January about one hour; afterwards maximum 6 hours, flexible schedule
  with breaks, no need to sit continuously.
- A regular clock shows remaining plan time only; the exam clock is separate.
- If the learner stops, the remaining plan is saved exactly; next day it is completed
  first, including new words already allocated. Then accumulated reviews, before
  allocating additional new words.
- (Superseded by DEC-35, items 06, 08 and 09.) Finishing the plan shows a short
  completion message, not a daily report. Reports are weekly.
- (Superseded by DEC-35, item 09.) Extra practice after the plan: only material already
  allocated/learned, not new mandatory units.
- During a memory wait, additional tasks in the same country may be allocated as part
  of the next plan. **Never unlock a country on time alone.**

**A — Q01/Q02 decided:**

- Yesterday's unfinished plan comes before the simulation, even if the simulation is
  postponed. The simulation is kept as a pending weekly task; the test is not deleted
  and next week's default day does not change.
- During the service period (until end of January), exceeding one hour is allowed
  **only on simulation day** to complete the test and the error analysis. Never
  shorten a test or allow overrun on a regular day. On a day when a postponed
  simulation takes place, the same exception applies.
- Planning proposal **E**: schedule at the first available slot after the previous
  plan is complete, without creating duplicate tests for the same week.

**A — Q06 decided in 0.4:** if at least two weekly simulations have accumulated, the
system decides whether to complete both, complete one, or postpone, based on progress
and time to the exam. There is no obligation to complete every debt, and a test not
taken is never marked completed. The proposed decision mechanism is in §8; the
priority of the previous plan is kept.

## §3.3 Work order when a check is pending

A decisions unchanged:

- Yesterday's work before simulation and new reviews; after previous work, handle
  debts and the test decision; reviews before new-word allocation; overrun of one hour
  only on an actual simulation day in the service period and only for the test and
  its analysis; after the service period no overrun above 6 hours.
- State `requires_learner_action` is distinct from `submitted_waiting`, `uncertain`,
  `expired`, `graded`, `verified`. The first is work still owed by the learner; the
  second is not evidence and does not complete a gate. Never require resubmission just
  to keep order.
- **A/Q10:** if all learner work in previous tasks is done and only an AI check is
  pending, do not block the rest of the day: new tasks in the same country may be
  allocated within the plan and time, after review debts, and subject to stopping
  new-word allocation while there is a review debt. When learner work is still
  required, completing the previous plan keeps priority as approved.
- A `submitted_waiting` task ends the learner's part for daily-queue ordering only; it
  does not end the mastery or gate requirement. Show two separate statuses:
  submitted / awaiting verification.
- With no previous-work obligation, a due simulation may be taken if other conditions
  hold; it must not substitute for open writing.
- If the decision is missing, do not unlock a new country.
- A delay alert appears only when the delay endangers progress toward the exam (see
  delay-forecast contract below); the regular waiting status is always accessible and
  is not an alert.
- Never give a pending task mastery credit or mark the country completed.
- On a service error there is no learning failure: a verified equivalent alternative,
  and if none exists, waiting with an explicit blocker. TTL end cancels the text; it
  does not become `incorrect`. A writing gate can never be opened through MCQ.

### Simulation debts (E)

- One debt per week. After the previous plan, one simulation at an available time if
  there is no valid simulation in the last week and time and inventory allow. After
  analysis, another on a different day only if fresh measurement is useful, given time
  to the exam and inventory. Never cover a debt with a phone/interrupted test.
- With no target date, do not invent urgency.
- The utility measure and ties need more calibration; do not label planning fully
  deterministic before calibration and fixture tests.

### Capacity

- Capacity is computed from **max(usable product date, learner start date)** and ends
  at the exam time, not at the end of the exam day.
- Ceilings with full availability: 56 hours max from 7 Dec to 31 Jan inclusive; to the
  evening of 28 Feb: 218 hours; to the evening of 31 Mar: 404 hours. These are gross
  ceilings, before simulations, absences, product preparation, fatigue, 96-hour gaps
  and inventory. With no actual date there is no personal forecast.
- **A/START-WINDOW:** 26 Dec 2026 is the latest date. A start on that date gives 37
  hours to end of January, 199 to a morning exam on 28 Feb, 385 to a morning exam on
  31 Mar, before deductions. See Appendix G. Never promise a release date.

### Planning and delay forecast — Q10

Hard order:

1. Previous work requiring the learner.
2. Simulation debts per already-approved rules.
3. Debt reviews before allocating new words.
4. Allowed tasks in the current country, considering memory gaps, daily time and
   inventory.

- Never prioritise new work before a previous-work obligation.
- Waiting alone is not learner work and does not extend a day.
- A verified alternative exercise required from her becomes `requires_learner_action`
  again and enters the queue by the age of the obligation.
- The learner's part of the plan being complete is separate from verification time; a
  learning reminder is not sent only because of a server-dependent check if no other
  work is allocated. If more tasks remain in the plan, it is not complete.
- Record the rationale and algorithm version for every choice.

### Target-risk alert

- On job state change, on plan computation and on the weekly forecast check, compute
  **slack** from available hours until the exam time, estimated remaining work,
  mandatory delays and maturation times, gate dependency, measured reviewer capacity
  and inventory.
- Alert when, compared with the no-delay route, the delay makes the route infeasible
  within the target envelope or reduces the margin below a professional reserve set
  in advance from measurement.
- Missing date or unmeasured capacity ⇒ "not enough data to assess risk", alongside
  waiting status and blocker state, with no fake forecast.
- De-duplicate an ongoing alert; show a material change, a verified alternative, or
  prioritisation / exam-postponement options for approval — never lower mastery
  conditions.
- Reserve threshold and capacity measure remain E/T. Do not claim 24/72 hours is a
  client threshold.
