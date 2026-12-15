---
id: S07D3-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/simulations/bank-v1.json
  - content/simulations/he/bank-v1.json
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every question of `bank-v1` passes an uncapped cross-provider sweep, so the Simulation
screen can offer a full fresh run (under DEC-33, 2 sentence-completion sections are held back today: sim-sc-l1-2 and sim-sc-l3-3; fix their questions first, since levels 1 and 3 need a third sentence-completion section for a fresh run).

## Background

DEC-32: a section with any flagged question is excluded (`excluded_by_review`). The second
uncapped Codex sweep after sprint 07d2 (2026-12-15) flagged 10 questions. The
original briefs still apply: `tasks/sprint-07-simulations/02-sim-bank-content.md`,
`tasks/sprint-07b-review-fixes/07-fix-bank-v1.md` and
`tasks/sprint-07c-exclusion-fixes/07-fix-bank-v1.md`.

## Decisions (do not reopen)

1. Questions to fix (10), with the finding (fourth sweep, 2026-12-15):
   - `sim-sc-l1-1-q1`: “Flew home” is an implausible distractor for a journey from the station directly to the front door.
   - `sim-sc-l1-2-q2`: “Politely” and “happily” are implausible distractors because neither addresses the listener’s difficulty hearing.
   - `sim-sc-l1-2-q3`: Adding a song or reducing ticket prices has no plausible connection to keeping the audience dry.
   - `sim-rd-l1-1-q3`: The Hebrew explanation incorrectly attributes both direction and distance to the immediately preceding sentence, which describes only distance.
   - `sim-sc-l2-2-q4`: “Abandon the task halfway” is an implausible recommendation for finishing the task correctly.
   - `sim-sc-l3-1-q1`: “Demonstrated” is also defensible because researchers can demonstrate that a reduction is possible without establishing that it will occur.
   - `sim-sc-l3-2-q4`: “Reject every document that disagrees” lacks a clear reference for what the documents disagree with.
   - `sim-sc-l3-3-q1`: “The theory remained demonstrated” is an unnatural English construction and an implausible distractor.
   - `sim-sc-l3-3-q2`: “Indifference” is an implausible distractor because accurately predicting a market collapse provides no indication of the analyst’s personal concern.
   - `sim-rs-l3-2-q3`: The Hebrew feedback incorrectly treats clear evidence of failure in option B as conclusive disproof, although evidence need not constitute proof.
2. How to fix:
   - A distractor that is ungrammatical or implausible: replace it with a grammatical,
     plausible option that is clearly wrong in context.
   - Two defensible answers: change the stem or the options so exactly one is right.
   - A passage claim that is factually wrong: correct the passage and any question or
     explanation that depends on it.
   - A key or explanation that overstates the text: align it with what the text says.
   - A wrong Hebrew explanation: correct it to match the English exactly.
   - A finding that relies on a regional variant (for example American "come in Monday"):
     change the item so no common variant makes a second answer correct.
3. Then audit every other question in the bank against the same rules and fix what you
   find: the next sweep checks all 69 questions, and any flag hides its whole section.
4. Never delete or rename a section or question id. Keep section types, levels and
   question counts. Leave `review_status` and `excluded_by_review` unchanged; the next
   sweep rewrites the list.

## Acceptance criteria

1. Every listed question is fixed; the report lists any that could not be, with the reason.
2. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
