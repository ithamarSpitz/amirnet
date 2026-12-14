---
id: S07F-T2
stage: 2
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: [S07F-T1]
allowed_paths:
  - src/sim/bank.ts
  - src/sim/bank.test.ts
  - src/sim/bankContent.test.ts
  - src/sim/engine.ts
  - src/sim/engine.test.ts
  - src/sim/report.ts
  - src/sim/report.test.ts
  - src/sim/simSession.ts
  - src/sim/simSession.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
---

# Goal

DEC-33: the simulation bank is gated per question, so a section with one flagged question
is still served (without it, with a shorter time limit), and a fresh simulation becomes
available as soon as enough sections qualify.

## Background

DEC-32 held back a whole bank section when any question had a review finding; DEC-33
(operator, 2026-12-14) replaces that for `bank-v1`. Read DEC-33 in `docs/decisions.md`.
`loadSimBank` in `src/sim/bank.ts` applies `excluded_by_review` today by section id.

## Decisions (do not reopen)

1. `excluded_by_review` entries name question ids (`sim-sc-l1-1-q2`). An entry naming a
   section id (`sim-sc-l1-1`) still holds back the whole section.
2. In `loadSimBank`, drop excluded questions. A section with exactly one question dropped
   stays in the bank without it; with two or more dropped it is removed.
3. The time limit of a served section scales with the questions kept:
   `minutes × kept / planned`, where planned is the exam profile's question count for
   that position (4→3: 4→3 min; reading 5→4: 15→12 min; restatement 3→2: 6→4 min). The
   scaled minutes are what the session sends to `open_section` (`p_minutes`); the SQL is
   unchanged.
4. Scoring and the report count the questions actually allocated in each section (a
   section served with 3 of 4 questions allocates 3), so an excluded question is never
   counted as wrong or missing.
5. `hasFreshInventory` and `pickSection` work on the served sections; nothing else about
   the branching changes.
6. Tests cover: one excluded question keeps the section with scaled minutes; two exclude
   it; a section-id entry excludes it; the report totals with a shortened section; the
   real `bank-v1` loads with its current exclusions without error.

## Acceptance criteria

1. Decisions 1–6 hold and are tested.
2. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not commit; the harness owns commits.
