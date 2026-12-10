# Feature Specification: AmirNet learning app ("Journal Around the World")

**Feature Branch**: `001-amirnet-learning-app`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Build the AmirNet exam-prep app from the translated
specification in `docs/spec/` (authoritative parts 00–14, A, G) and the repository
decisions in `docs/decisions.md`. Everything must be free, use simple tools, have a Hebrew
UI and no AI calls."

This feature spec restates what the product must do for each learner (open sign-up, DEC-28). The detailed source
of truth stays in `docs/spec/`; every requirement below names the part it comes from.
Where the translated spec leaves something open, `docs/decisions.md` (DEC-nn) closes it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Daily plan with spaced reviews (Priority: P1)

The learner signs in, answers a short fatigue question, and gets today's plan in the
approved order: unfinished work from yesterday first, then simulation debt handling, then
due reviews and matured checks, then new material in the current country only when no
review backlog remains. She works through short tasks and can stop at any time; the
remainder is saved exactly and comes first tomorrow.

**Why this priority**: The plan and the scheduler are the core of the product; every other
part feeds them.

**Independent Test**: With a controlled clock and a fixed set of learner state (prior
tasks, due reviews, matured checks, new units), the planner returns the same ordered task
list, remaining minutes and reason every time; no new unit is allocated while a backlog
exists.

**Acceptance Scenarios**:

1. **Given** yesterday's plan has two unfinished tasks and three reviews are due, **When**
   the learner starts today, **Then** the two unfinished tasks come first in their
   original order, then the reviews, and no new word is allocated.
2. **Given** no backlog and spare review capacity, **When** the plan is built, **Then** new
   units come only from the current country.
3. **Given** only a server-side wait remains (no learner action), **When** the plan is
   built, **Then** it is not treated as unfinished learner work.
4. **Given** a regular day in the service period (until 31 Jan), **When** the plan is
   built, **Then** it does not exceed about one hour; only a simulation day may exceed it.

---

### User Story 2 - Mastery evidence and country gate (Priority: P1)

Each word sense, grammar point and skill needs independent evidence, then delayed checks
at least 24 hours and at least 72 hours later, before it counts toward the country gate.
A country opens when every mandatory unit has ever been verified validly (Q03), even if a
word was later forgotten; forgotten words return to mandatory practice without re-locking
anything.

**Why this priority**: The gate is the binding learning rule of the product.

**Independent Test**: Feed timed evidence events (including guesses, aided attempts,
withdrawn items and out-of-order decisions) to the mastery module and check state, gate
eligibility and unlock history.

**Acceptance Scenarios**:

1. **Given** initial evidence on Sunday 09:00 and 17:00, **When** a delayed check is
   answered Monday 09:01, **Then** it is not a valid ≥24 h check.
2. **Given** a correct answer the learner reported as a guess, **When** evidence is
   recorded, **Then** it is not verifying evidence.
3. **Given** a word verified once and later forgotten, **When** the gate is evaluated,
   **Then** the word still counts as ever-verified-valid and is scheduled for mandatory
   review.
4. **Given** a country already unlocked, **When** an item used for its gate is withdrawn,
   **Then** the country stays unlocked.

---

### User Story 3 - Story journey and journal (Priority: P2)

The learner travels through four countries (Switzerland, England, Italy, Japan) in a fixed
story led by an old English journal and an illustrated guide. Each country has an opening,
chapters of short learning stations, a summary task, a gate test and a saved journal page.
Unlocked chapters stay open.

**Why this priority**: The story is the reward and motivation; it needs the engine first.

**Independent Test**: Walk a seeded country from opening to journal page with a test
account; progress survives refresh and device switch; no chapter re-locks.

**Acceptance Scenarios**:

1. **Given** a completed station, **When** the page is refreshed, **Then** the station stays
   completed and the next station is offered.
2. **Given** an unlocked chapter, **When** the learner returns to it, **Then** it opens
   without unlocking new mandatory material.

---

### User Story 4 - Simulations and readiness (Priority: P2)

A weekly full simulation follows the versioned exam profile (core 23 questions / 39
minutes plus two experimental sections or a 12-minute writing task), with a deadline-based
clock that survives refresh, followed by error analysis. Readiness is shown as measured
counts with denominators; no score or exemption chance is shown.

**Why this priority**: Exam practice is required weekly but depends on content and engine.

**Independent Test**: Run a simulation with refresh and pause in section 2; the clock does
not reset, a closed section cannot be reopened, and an interrupted test is saved as
practice that does not count as readiness.

**Acceptance Scenarios**:

1. **Given** a running section, **When** the page is refreshed, **Then** the remaining time
   is computed from the server deadline.
2. **Given** 6 independent correct out of 10 opportunities with 2 uncertain, **When**
   readiness is shown, **Then** it shows 6/10 and 6/6 separately.

---

### User Story 5 - Writing with drafts that survive going offline (Priority: P2)

The learner writes sentences, paragraphs and essays. Drafts save locally (encrypted)
even without network and reopen after the network returns. Text is deleted 30 days after
creation; results and feedback that do not reconstruct the text stay.

**Why this priority**: Writing is required practice and the privacy rules are binding.

**Independent Test**: Write offline, close, reconnect, reopen; check the save states shown,
then advance the server clock past 30 days and confirm the text cannot be read or sent.

**Acceptance Scenarios**:

1. **Given** the device is offline, **When** the learner types and closes the app, **Then**
   the draft is stored as ciphertext and the UI said "saved on this device", not "saved".
2. **Given** a draft created at T, **When** the server time reaches T + 30 days, **Then**
   reads, writes and sends are refused and the draft key is gone.

---

### User Story 6 - Reminders, reports and settings (Priority: P3)

The learner sets the exam date (optional), simulation day and reminder time. A phone
reminder arrives at the set time only if today's plan is incomplete, at most once per
local day and device, never after local midnight. A weekly report shows pace and what is
missing.

**Why this priority**: Supports habit and planning; not needed for the learning core.

**Independent Test**: With a controlled clock, check that the reminder decision function
sends once, skips a completed day, and never sends for the previous day after midnight.

**Acceptance Scenarios**:

1. **Given** the plan is complete at 19:01:59, **When** the 19:02 check runs, **Then** no
   reminder is sent.
2. **Given** no exam date, **When** the weekly report is built, **Then** it says the risk
   cannot be estimated.

### Edge Cases

- Two devices submit the same task: one canonical result, no double evidence (B05, X01).
- A decision arrives days after the attempt: memory timing uses the attempt time and the
  canonical event order (A21).
- DST day in Israel: the plan day uses Asia/Jerusalem, maturation uses elapsed time
  (X2-09).
- Audio fails to play: no transcript is opened as "difficulty" and no evidence of
  difficulty is recorded (A17, B09).
- Missing or defective content: a content blocker, never a learning failure (R22, F17).
- Supabase project paused: a static page with Hebrew reactivation instructions (§11).
- Backup restore: not applicable, no backups exist (DEC-21).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST allow anyone to sign up with email and password, activate
  the account only after email confirmation, sign in, and reset the password by email
  link; sign-up and reset never reveal whether an account exists. A Hebrew privacy
  notice is linked from sign-up and sign-in. [§3.1, §11, DEC-28]
- **FR-002**: The system MUST present all UI text in Hebrew, right to left, and all English
  learning content left to right marked as English; Hebrew text MUST come only from
  resource files. [§1, §7, DEC-03]
- **FR-003**: The system MUST run an initial diagnosis with a confidence question before
  the answer is revealed and report unmeasured areas as "not yet measured". [§3.1]
- **FR-004**: The system MUST build the daily plan in the approved order and task kinds
  (prior learner action, simulation obligation, due reviews and matured checks, new units
  only without backlog), stable for identical inputs. [§3.2, §3.3, §5.3, Q01, Q02, B11]
- **FR-005**: The system MUST schedule reviews with FSRS (retention 0.90) and keep mastery
  evidence separate from FSRS. [§5.1, DEC-22]
- **FR-006**: The system MUST record evidence per sense and evidence type with content
  version, item family, server time, aid and result, and MUST exclude guesses, aided
  attempts and withdrawn items from verifying evidence. [§5.1]
- **FR-007**: The system MUST require delayed checks ≥24 h after the later initial
  evidence and ≥72 h after the first valid delayed check, measured in elapsed server
  time. [§5.1, §5.4, DEC-23]
- **FR-008**: The system MUST unlock a country only when every mandatory unit is
  ever-verified-valid and the stage's grammar, skill and story conditions are met; unlock
  history is append-only and never re-locked. [§5.2, Q03]
- **FR-009**: The system MUST grade answers with local deterministic checks only and MUST
  NOT call any AI service. Paragraph and essay writing MUST NOT produce pass/fail
  evidence. [§12, DEC-04, DEC-05]
- **FR-010**: The system MUST store draft text only as AES-GCM ciphertext, keep it locally
  when offline, reopen it only after the network returns, and refuse access from 30 days
  after creation with no extension. [§10, §10.1, Q05, Q07, Q09, DRAFT-REOPEN, DEC-18]
- **FR-011**: The system MUST show distinct save states: typing, saved on this device,
  saved, error, expired; it MUST never show a save that did not happen. [§10.1, §14]
- **FR-012**: The system MUST run weekly simulations from a versioned exam profile with a
  deadline-based clock, no return to a closed section, and readiness shown with
  denominators and no score prediction. [§2.1, §8]
- **FR-013**: The system MUST send at most one Web Push reminder per local day and logical
  device, only while today's plan is incomplete, never after local midnight for the
  previous day. [§11, Q14, DEC-20]
- **FR-014**: Dropped by the user's decision of 2026-12-10: no backups (DEC-21,
  RISK-04). [§10.2, Q13]
- **FR-015**: The system MUST enforce row-level access so each role reaches only its data
  (learner, planner, vault, reminder). [§10.1 B07/B14]
- **FR-016**: The system MUST validate all content before release: schema, unique keys,
  separate item families, licence and attribution fields, Hebrew only in Hebrew resource
  files, and complete coverage of every mandatory unit of every country. [§4, §13.4,
  DEC-11]
- **FR-017**: The system MUST store the exam date, simulation day and reminder time as
  settings without silent defaults. [§3.1, DEC-09]

### Key Entities

- **Learner settings**: exam date (optional), simulation day, reminder time, time zone.
- **Content version / item**: versioned English item with family id, target senses,
  evidence type, accepted answers, licence; Hebrew glosses in Hebrew resource files.
- **Sense**: one meaning of a word entry; the unit of mastery.
- **Attempt**: one answer to one opportunity, with server times (shown, submitted,
  decided), aid state, confidence and result.
- **Evidence**: a valid result for one sense and evidence type, linked to its attempt.
- **Memory state**: FSRS card per sense and knowledge type.
- **Daily plan / task**: immutable ordered task ids per local day with kind and status.
- **Country / chapter / station / unlock**: route structure and append-only unlock log.
- **Simulation / section**: profile version, deadlines, answers, validity.
- **Draft**: id, created_at, expires_at, ciphertext versions; key held separately.
- **Reminder log**: learner, local day, logical device, outcome.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For 100% of a fixed suite of planner scenarios, two runs with identical
  inputs return the identical task order, remaining minutes and reason.
- **SC-002**: In the mastery test suite, 0 cases unlock a country before every mandatory
  unit has valid initial and delayed evidence, and 0 cases re-lock an unlocked country.
- **SC-003**: The learner can resume an interrupted task on another device with 0 lost
  confirmed answers.
- **SC-004**: 0 network requests to any AI service in the product.
- **SC-005**: After 30 days from creation, 0 draft texts are readable through any app
  path.
- **SC-006**: Monthly running cost is 0.
- **SC-007**: Content validation fails the build for any mandatory unit without enough
  item families, any item without licence data, or any Hebrew outside Hebrew resource
  files.

## Assumptions

- Open sign-up; each learner's data is private to them (DEC-28); Android phone and desktop browser.
- An internet connection is needed except for local draft saving.
- The exam date is unknown; the 2026-12-26 start target is at risk (DEC-02).
- Content is produced at build time by agents and validators, not by paid services or
  human editors; harness coder agents write and an independent reviewer of another
  provider checks each batch (DEC-29, RISK-01).
- Cloud accounts (one Supabase project; the existing GitHub account) are created by the user later;
  work that needs them waits (DEC-25).
