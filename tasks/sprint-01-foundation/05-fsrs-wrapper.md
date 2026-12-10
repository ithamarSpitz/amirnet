---
id: S01-T5
stage: 3
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S01-T2
allowed_paths:
  - src/core/fsrs.ts
  - src/core/fsrs.test.ts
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

`src/core/fsrs.ts` schedules reviews with ts-fsrs at 0.90 desired retention and applies
the spec's attempt-to-rating rules, so no undecided or guessed answer ever counts as a
successful recall.

## Background

FSRS is for scheduling only; mastery is a separate module
(`docs/spec/05-algorithms.md` §5.1, DEC-22 in `docs/decisions.md`). The spec says: never
mark Hard for a wrong attempt (Again on failure); `uncertain`, `pending`,
`invalid_item` and `assisted` are attempt outcomes that must not update memory state;
with no real recall, no positive event is fed; the confidence→rating mapping must be
documented. Confidence is asked before the answer is revealed with three values: knew,
hesitated, guessed (§3.1). Task S01-T1 installed `ts-fsrs` 5.4.2. Task S01-T6 imports
the outcome and confidence types from this file.

## Decisions (do not reopen)

1. Export `type AttemptOutcome = "correct" | "incorrect" | "uncertain" | "pending" |
   "invalid_item" | "assisted"` and `type Confidence = "knew" | "hesitated" |
   "guessed"`.
2. Export `ratingFor(outcome: AttemptOutcome, confidence: Confidence | null): Rating |
   null` with this table (documented in a doc comment):
   - `correct` + `knew` → `Rating.Good`
   - `correct` + `hesitated` → `Rating.Hard`
   - `correct` + `guessed` → `Rating.Again` (a guess is not recall)
   - `correct` + `null` → `Rating.Good` (activity without a confidence question)
   - `incorrect` (any confidence) → `Rating.Again`
   - `uncertain`, `pending`, `invalid_item`, `assisted` → `null` (no update)
   `Rating.Easy` is never produced.
3. Export `type MemoryCard` (the ts-fsrs `Card` type), `newMemoryCard(now: Date):
   MemoryCard`, and `applyAttempt(card: MemoryCard, outcome: AttemptOutcome, confidence:
   Confidence | null, now: Date): { card: MemoryCard; applied: boolean }`. When
   `ratingFor` returns `null`, return the same card unchanged and `applied: false`.
4. One scheduler instance created with `fsrs(generatorParameters({ request_retention:
   0.9, enable_fuzz: false }))` so results are deterministic in tests. Export
   `DESIRED_RETENTION = 0.9`.
5. Pure module: `now` is always passed in; no ambient clock reads.

## Acceptance criteria

1. `src/core/fsrs.test.ts` covers every row of the Decision 2 table, including that no
   input returns `Rating.Easy` or returns `Rating.Hard` for `incorrect`.
2. The tests show `applyAttempt` with `pending` returns `applied: false` and a card
   deep-equal to the input.
3. The tests show a `correct`/`knew` attempt on a new card sets a `due` date later than
   `now`, and an `incorrect` attempt on a reviewed card produces a `due` no later than
   the `due` a `correct`/`knew` attempt would produce from the same card and time.
4. The tests show two runs with the same inputs give identical cards (no fuzz).
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not change the pinned `ts-fsrs` version; no new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
