---
id: S07F-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/sim/simSession.ts
  - src/sim/simSession.test.ts
  - src/screens/Simulation.tsx
  - src/screens/simulation.test.tsx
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

A simulation run counts toward readiness only when it really was continuous, on a fine
pointer, and online within the allowed outage; no client action can overwrite a newer
saved answer; and an expired section never strands the learner.

## Background

The cross-provider Codex reviews (2026-12-13) of the simulation client returned FAIL. The
original briefs `tasks/sprint-07-simulations/06-sim-session.md` and
`07-simulation-screen.md` and the DEC-31 rules still apply. The store and SQL already keep
the saved answer on a flag-only save.

## Decisions (do not reopen)

1. Findings to fix:
   - [blocker] simSession.ts:617 — the flag button resends the tab's cached choice when one
     exists, so flagging from a stale tab can overwrite a newer saved choice and outcome.
     A flag change sends the flag only (no choice, no outcome).
   - [major] Simulation.tsx:103 — resuming on a phone after the final section expired can
     count the run as valid, because initialization finishes it before the device check
     runs. Run the device check before any finish or resume step.
   - [major] simSession.ts:348 — refreshing before the offline timer fires loses the
     outage start, so a reconnect after more than 30 seconds offline can stay eligible.
     Persist the outage start (as the pending-loss record already is) and restore it.
   - [major] simSession.ts:480 — if the server-time request fails after a forward clock
     jump, the client can close an unanswered section before its server deadline. Never
     close a section on local time alone; without a server time, wait and retry.
   - [major] Simulation.tsx:97 — leaving the simulation screen stops automatic
     advancement, so a long break across a deadline still counts as continuous. On return
     (mount, visibility, focus), reconcile with server time: close every section whose
     deadline passed and mark the run not continuous when a deadline passed unattended.
   - [major] Simulation.tsx:139 — if a section expires while offline, reconnecting leaves
     the run on an error screen whose only button abandons it. Reconnect resumes at the
     right section (or the report) instead.
2. Each finding gets a test that fails before the fix.

## Acceptance criteria

1. Every finding in Decision 1 is fixed and covered by a test.
2. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not commit; the harness owns commits.
