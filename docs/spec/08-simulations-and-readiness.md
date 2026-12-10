# 08 — Simulations and readiness measures

Source: SPEC v0.11 §8, §8.1, §8.2.

## §8 Simulations

- A fixed day per settings; a special plan including the test and error analysis;
  postponement due to a previous plan and the hour overrun in the service period per
  §3.2.
- **The test bank is separate from the practice bank.** Each section has id, type,
  level, question list, time, version.
- Before starting: profile, instructions, audio check, time scope, distinction between
  practice and readiness simulation.
- During a test: no translation, hint, learning transcript, immediate feedback or
  answers. Official text read-aloud per profile; it is not forbidden aid where NITE
  allows it.
- After start: **server deadline per section**; the clock is shown/hidden per profile.
  Answers saved; going back within a section allowed; flagging questions;
  instructions count against time; no going back after a section closes; no time
  carry-over. Voluntary move-on only after answering all questions in the section;
  time expiry moves on automatically and marks `unanswered`.
- Intentional pause and resume with remaining time — **practice only**, not a
  readiness measure. A technical refresh does not reset the deadline.
- Significant network loss / intentional pause / device change / aid / early exposure
  disqualify readiness classification; they do not delete practice.
- The site cannot enforce absence of outside help; this is a self-measure, not a
  proctored test.
- **Desktop only for readiness simulation, phone for practice.** Device detection is
  not tamper-proof; rely on user confirmation and technical info, not screen width
  alone.

## §8.1 Simulation debts — Q06

**A:** the system decides by progress and time remaining to the exam. Never change the
fixed simulation day in settings because of a postponement.

**E (proposed planning rule, needs calibration):**

- Per week store `obligation_id, due_date, status, reason, linked_session_id`. States
  `pending / deferred / planned / completed / skipped`. An interrupted simulation or
  phone practice does not complete a valid readiness simulation obligation. For
  planning, also account for practice already done so exposed content is not repeated.
  Do not create debts for future weeks and do not duplicate an existing debt.
- After the previous plan is finished, evaluate time to exam (if known), date of last
  valid simulation, recency and amount of evidence, skill gaps and time pressure, fresh
  test inventory, free time and the time cost of a test plus error analysis.
- If a fresh measure is needed and there is time and inventory, allocate one
  simulation; after its analysis, re-evaluate whether another one on separate days has
  learning value relative to reviews and error correction. If no further value, mark
  old debts `skipped` with reason, not `completed`. If a valid test cannot be held,
  keep `deferred` with reason and re-check on a suitable day.
- With no exam date, do not invent urgency; use evidence and weekly frequency. After
  the exam date, do not auto-schedule preparation for it.
- Proposed: at most one full simulation per day, and no additional simulation before
  the previous one is analysed.
- Numeric thresholds for picking an additional debt are tested in a capacity model and
  planning tests, not derived arbitrarily from an AmirNet score.
- Show the plan change in the daily explanation and the reasons in the weekly report.
  No per-decision approval needed.

## §8.2 Section selection and readiness

**Candidate branching (E):** 3 internal difficulty levels; first section at medium
per NITE FAQ (R2). Diagnosis adapts regular practice, not the simulation opening. The
next section is chosen from an unexposed bank by cumulative performance across all
previous sections, not only the last. Experimental initial threshold: below 50% go
down, above 80% go up, otherwise stay, with minimum sample and algorithm version. No
claim that this is the NITE algorithm or that the levels are equivalent. Quality
review needs items at every level and balanced content.

Sizing: 20 core simulations × 23 = 460 items on a single path. A conservative bank of
20 alternative sections per level at every position, except the medium-only first
section, needs 20 × (4 + 3 × 19) = 1,220 core items and 60 reading passages, before
experimental sections/reserve. Not all branches need to be pre-allocated to the
learner. These are planning sizes, not existing inventory. Measure how many weeks are
actually needed, including reserve for phone practice; questions exposed on any
device are not used for readiness. If inventory runs out — a message; never present
a repeat as a new test. Coverage for the whole planned simulation window must be
proven in advance; a shortage after release is a fault, not a delivery method.

**Weekly report:** actual hours; words allocated/exposed/verified/forgotten; evidence
per sense; backlog; delayed-check accuracy (numerator/denominator); unaided accuracy
by skill and level; response time and unanswered; success in valid simulations (N,
version, levels); guide conclusion and pace forecast.

- Never combine different measures into an unexplained "readiness %". Insufficient
  data shows "not enough data".
- The forecast is a capacity range, with scenarios and waiting days.
- Score 134 is not a linear conversion from 23 questions. Checking whether reliable
  calibration exists is a separate blocker; until then, no estimated score.
- Skill rating on new performance and time tracking, not on already-solved questions.
  An invalid simulation is explained and separated in the report.

**E — branching denominator:** all valid questions allocated in closed sections,
including unanswered (not correct). A disqualified item disqualifies the session's
readiness measure and does not artificially improve the denominator. Example: 3
correct, 1 wrong, 2 unanswered = 3/6 for branching, 3/4 conditional accuracy. Minimum
sample and thresholds still E. Interrupted practice and its analysis are recorded as
an activity done, not a valid simulation; the measurement debt is evaluated per Q06,
with no double counting. **A question shown, even unanswered, is not fresh.**
