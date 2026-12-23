---
id: S20b-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/**
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A practice set never asks the same exercise twice when two planned words share it.
The S20 journey test (`src/journey.test.ts`, "every practice set has exactly
PRACTICE_SET_SIZE different questions") fails on current main:

```
day 41 (switzerland) set: the same exercise was asked twice in one set: ch-b06-authority-n-2, ch-b06-authority-n-1
day 42 (switzerland) set: the same exercise was asked twice in one set: ch-b06-identification-n-1
```

## Cause

In `content/countries/switzerland/batches/ch-b06.json` the two senses of one lemma share
exercises: every `authority` exercise lists `senseIds: ["authority-n", "authority-n-2"]`,
and `ch-b06-identification-n-1` (the only recall) lists both `identification` senses.
When the plan has `learn:` tasks for both senses on one day, `exercisesForTask` in
`src/learning/taskExercises.ts` returns the same shared exercises for each task. The
question lists in `src/screens/Play.tsx` and `src/journey/learner.ts` then hold one
exercise twice. The content is valid: one exercise may give evidence for both senses.

## Required behaviour

- In one plan's question list, an exercise id appears at most once. Fix it at one shared
  point that both `Play.tsx` and `src/journey/learner.ts` use. If they build the list
  separately today, move that step into a function in `src/learning/` that both call.
- A task whose items were all already listed for another task still completes, in the
  same way as when its own items are answered. Answering the shared exercise records
  evidence for every sense in its `senseIds`, as it does today. No task stays open
  forever, and no day becomes unclosable.
- Do not change content, gates, intervals or `PRACTICE_SET_SIZE`. Do not weaken the
  journey test's invariants.

## Tests

- A unit test with a two-sense pack whose exercises all list both senses, and a plan with
  `learn:` for both: each exercise is asked once, both tasks complete, and both senses get
  evidence.
- The full `src/journey.test.ts` and `src/journeyScreens.test.tsx` pass.

## Report

Say where the de-duplication lives and how a task with no items left completes.
