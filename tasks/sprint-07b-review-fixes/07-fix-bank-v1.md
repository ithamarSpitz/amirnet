---
id: S07B-T7
stage: 1
model_class: hard_worker
timeout_minutes: 60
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

Test bank `bank-v1` passes the independent Codex review: every finding below is fixed,
and every question is audited for the same kinds of problems.

## Background

DEC-29, DEC-30 and DEC-31. The required cross-provider review (Codex, 2026-12-13)
returned FAIL with at most five findings, so more of the same kind may exist. The bank
must still follow `tasks/sprint-07-simulations/02-sim-bank-content.md` (18 sections,
69 questions, right-answer spread, passage lengths); `src/sim/bankContent.test.ts`
checks it in `npm test`.

## Decisions (do not reopen)

1. Codex findings to fix:
   - sim-sc-l2-1-q4: Both “so” and “although” fit. With “although,” asking a friend failed to close the shortfall.
   - sim-sc-l3-3-q1: Both “unproven” and “unnoticed” fit. The new evidence could have drawn attention to a previously overlooked theory.
   - sim-rs-l1-1-q1: The keyed answer says everyone arrived late, but the stem allows for absences.
   - sim-rs-l1-2-q3: The first distractor changes both the arrival time and the relationship between clauses, from contrast to cause.
   - sim-rd-l3-1-q2: The passage and Hebrew explanation describe the materials releasing sunlight after dark. They release stored heat, as the keyed option states.
2. Every question must have exactly one defensible answer. Restatement distractors change
   exactly one of negation, quantity, modality, cause, time or contrast. Passages,
   keyed options and Hebrew explanations must agree with each other.
3. Then audit all 69 questions for the same classes and fix what you find. Keep every
   id, the section count, question count and the right-answer spread rule. Keep
   `review_status` `"pending_cross_provider"`.

## Acceptance criteria

1. Every finding in Decision 1 is fixed.
2. The bank content test from S07-T2 passes unchanged.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
