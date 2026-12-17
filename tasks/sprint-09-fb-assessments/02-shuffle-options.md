---
id: S09-T2
stage: 2
model_class: hard_worker
timeout_minutes: 75
review: true
allow_protected: false
depends_on:
  - S09-T1
allowed_paths:
  - src/games/shuffle.ts
  - src/games/shuffle.test.ts
  - src/games/templates.tsx
  - src/games/GameShell.tsx
  - src/games/games.test.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/Diagnosis.tsx
  - src/screens/Diagnosis.test.tsx
  - src/content/shippedOptions.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Multiple-choice options are shown in a shuffled order for each new attempt, stable within
that attempt, and grading and feedback stay correct (DEC-35 item 03).

## Background

DEC-35 item 03 (`docs/decisions.md`). In many shipped choice exercises the correct
option is first, so its position gives it away. A choice exercise has `options: string[]`
and `correctIndex` (`src/content/exercise.ts`); `grade()` in `src/core/grading.ts`
compares the response's `index` with `correctIndex`; Hebrew explanations are an array
indexed like `options` (`GameShell`, `explanations[result.response.index]`). The choice
UI is in `src/games/templates.tsx`. S09-T1 added resumable assessment sessions
(`src/learning/assessmentSession.ts`).

## Decisions (do not reopen)

1. New `src/games/shuffle.ts`: a deterministic permutation from a string seed (a small
   seeded PRNG such as mulberry32 over a string hash, plus Fisher-Yates). No new
   dependency.
2. The option's identity is its original index. The template displays options in the
   permuted order but always reports the original index in the response, so `grade()`,
   stored outcomes and `explanations[index]` are unchanged. Do not modify content files
   or `grading.ts`.
3. The seed identifies the attempt: `taskSlotId | exerciseId | attemptOrdinal | localDay`
   (for the diagnostic, its session from S09-T1 provides these). The same attempt after a
   refresh or resume shows the same order; a new attempt (another day, another ordinal or
   another task slot) gets a new order. `GameShell` takes an optional `shuffleSeed`
   prop; without it, the order is unchanged (keeps existing tests valid).
4. Play and Diagnosis pass a seed for every choice exercise. `match` and `typed`
   exercises are unchanged.

## Acceptance criteria

1. Unit tests for `shuffle.ts`: deterministic for a seed, a permutation of all indices,
   and over 100 pairs of different seeds at least 90% give different orders for a
   4-option list.
2. Test over all shipped content (every choice exercise in `content/countries/**` and
   the sample pack, each with 20 different attempt seeds), counted over all
   (exercise, seed) trials together, not per exercise: for 4-option exercises the
   correct option appears in each of the 4 positions between 20% and 30% of the time,
   and in no position more than 40%.
3. Tests: clicking the displayed option that holds the original `correctIndex` grades
   correct, any other grades incorrect, and the Hebrew explanation shown matches the
   option clicked.
4. Test: remounting the same attempt (same seed) shows the same order.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Never weaken a test to hide a regression. No new runtime dependencies.
- Do not commit; the harness owns commits.
