# 02 — Exam profile and measurable goals

Source: SPEC v0.11 §2 (incl. "Exam structure change") and §2.1. Source refs R1–R3
(NITE AmirNet guidance pages).

## §2 Exam profile

The exam profile is **versioned data with an effective date, not a code constant.**

2026 baseline:

- Six core sections with 4/4/5/3/3/4 questions and 4/4/15/6/6/4 minutes: 23 questions,
  39 minutes.
- Two experimental sections (3–7 minutes each) **or** writing (12 minutes).
- Question time is therefore 45–53 minutes with two sections, or 51 with writing,
  before any transition time.
- Writing section: 90–120 words per the practice sample.
- An experimental section may add one or two points per current guidance; the site
  does **not** compute this as a real score.
- The real exam is adaptive **per section, not per question**; the 2027 profile is
  not final.
- Practising reading with text read-aloud (officially available since April 2026)
  must be kept separate from listening-comprehension questions.

| Skill | What is taught | Unaided evidence |
|---|---|---|
| Vocabulary | form, meaning in context, relevant senses, collocations, pronunciation | independent recall + new context + delayed memory |
| Sentence completion | syntax cues, linking, meaning and distractors | new exam-style questions |
| Grammar | rule, relevant exceptions, word families | application in varied situations without a hint about the rule |
| Reading | main idea, reference, details, inference, meaning in context, paragraph structure, time | unseen text and reasoned/closed answer |
| Restatement | equivalence, negation, quantity, modality, causality, temporal relations, contrast | identifying equivalence, independent rephrasing where required |
| Listening | idea, details, discourse comprehension, passage completion | new audio passage without transcript, profile limits |
| Writing | sentence → paragraph → essay; relevance, organisation, grammar, vocabulary | new independent writing, verified checking |
| Speaking | only if the exam profile requires it | B: valid specification and rubric required; transcription is not enough |

The system does not promise a CEFR level, permanent absolute mastery, or an AmirNet
score. The readiness report is based on practice evidence and simulations. A numeric
score is allowed only after reliable calibration on a population with real results —
**currently a blocker, not a released feature.** The learner can see real progress
without an estimated official score.

### Exam structure change

- Periodic checks of **official sources only** (proposed weekly). A detection
  mechanism is not proof of completeness. The developer defines an accessible official
  source, change detection, error filtering, and review before notification.
- Do not rely on AI summaries only; do not bypass site blocking.
- **A (Q04 decided):** if no free and reliable automatic detection mechanism is
  found, the site administrator may manually enter a proposed profile based on an
  official announcement, with source and date. The decision to update the study plan
  stays with the client. Do not present manual monitoring as automatic.
- Store a new `exam_profile` in state `proposed`, with source date, comparison with
  the existing profile, content requirements, time impact and plan.
- Explicit approval is stored even if content is missing. Activation only after the
  applicability, consent and content conditions in §2.1 are met. Rejection keeps the
  previous profile and shows a mismatch warning.
- Do not lose history or unlocks, but mark new requirements for completion. After a
  change, reports separate profiles. Do not show readiness for a new profile before
  checked content exists.

## §2.1 Profile and version contract

NITE guidance checked 7 Dec 2026:

- Core sections 1, 2, 6: sentence completion, 4 questions and 4 minutes each.
- Section 3: reading, 5 questions / 15 minutes.
- Sections 4, 5: restatement, 3 questions / 6 minutes each.
- Total 23 questions, 39 minutes.
- Two experimental sections, from: lecture/conversation — 5 questions on 3 passages of
  about 30/60/90 seconds, 7 minutes; listening completion — 4 passages of about 20
  seconds, 4 minutes; word formation 4/3; grammar in context 4/4; **or** a single
  writing task of 12 minutes. Both experimental sections may be of the same type.
- Question time range 45–53 minutes, or 51 minutes on the writing track.
- The first section is chosen at medium difficulty; the rest follow the answers so far.
- No carry-over of time between sections; going back within a section is allowed;
  early move-on only if all questions in the section are answered; automatic expiry.
- **D (verified 9 Dec 2026 against NITE pages M4–M6, Appendix F):** both listening types
  allow unlimited replays within the section time, showing/hiding the written
  questions or options, a progress bar, and context that does not reveal the answer.
  Lecture/conversation: one or two speakers. Listening completion: one speaker and a
  functional end tone before the sentence completion. The tone is an exam signal,
  not an entertainment effect.
- Writing: 90–120 words; content and organisation, linguistic and grammatical
  richness and accuracy, punctuation and capital letters.
- Keep separate fields for each control and rubric. Do not copy sample items.
- Before freezing, re-verify applicability for the target date.
- There is no validated scoring formula; do not convert 80% to a score or to an
  exemption probability. A gradual 2027 change depends on an official announcement,
  not an estimated date.

### Profile fields

`profile_version, published_at, effective_from, effective_to, evidence_url,
verified_at, approval_state, content_state, target_exam_at, activated_at`

- Client approval is stored even when no content is ready; never activate a profile
  on approval alone.
- Choose the profile by exam date, applicability, approval and verified content.
- If the target is unknown or applicability uncertain, continue practice with a
  profile warning.
- Changing the target, a cancelled announcement or a transition date require
  recomputation; an active session and earlier results stay locked to their version.
- No silent update of the study plan.
- Internal branching threshold, **E only:** cumulative rate <50% goes down, >80% goes
  up, 50–80 inclusive stays. Minimum evidence to be set in a pilot; for example
  3/4 = 75% stays medium, 4/4 = 100% is a candidate to go up. Do not call this the
  NITE algorithm.

### Reporting

- A report includes total opportunities, decided, correct, uncertain, assisted,
  unanswered and exposed counts. Example: 6 correct out of 10 opportunities of which 6
  were decided is shown as "6/10 decided and correct" next to "6/6 conditional
  accuracy", **not** "100% mastery".
- Do not aggregate levels/profiles as if equivalent.
- Minimum evidence for a readiness conclusion is set in advance by experiment; until
  then show "not yet measured enough".
- Only desktop and continuous simulation count for readiness data; phone and paused
  sessions are practice.
- Exam strategy (answer even when unsure) is separate from mastery evidence, which
  does not credit guessing.

### E/B10 change approval and opportunity status

- Change approval is bound to the profile version, impact summary, skills and
  applicability shown. A technical fix that does not change the consent is documented;
  a material change requires new approval.
- Urgent item or licence withdrawal overrides content lock; never swap an item inside
  a test silently. An affected session is marked invalid for readiness measurement,
  allowed history is kept, and a fresh alternative is scheduled.
- Assistance, exposure and difficulty flags may overlap. Each opportunity has **one
  primary status**: independent correct, independent wrong, undecided, assisted,
  unanswered, invalid — with explicit precedence: **invalid first, then unanswered,
  assisted, undecided, and finally independent correct/wrong.**
- Reporting includes N opportunities, N valid, N independently decided and
  conditional accuracy; a zero denominator = "not measured".
