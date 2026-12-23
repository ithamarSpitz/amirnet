---
id: S21-T1
stage: 1
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/games/**
  - src/screens/Play.tsx
  - src/screens/*.test.tsx
  - src/games/*.test.ts
  - src/games/*.test.tsx
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The feedback after a choice answer always belongs to the option the learner clicked.
Find out whether a mismatch can happen, fix every way it can, and prove it with tests.

## Observation

In a browser click-through of a local build (demo mode, headless Chromium, 2-core VM
under heavy load), a Playwright script read the options of `ch-b01-asset-n-2`, then
clicked the last option ("an unnecessary delay", original index 1). The feedback
showed the explanation for original index 0 ("a personal weakness"). It did not
reproduce in 4 later runs (20 checks), and the option order read twice 1.5 s apart was
stable. Playwright's `nth(k).click()` resolves the element at click time, so if the list
was re-ordered between reading and clicking, the click would land on a different option
than the one read.

## What the code does (check it, do not trust it)

- `src/games/templates.tsx` `ChoiceBody` shows the options in
  `shuffledOrder(options.length, shuffleSeed)` order (`useMemo` on `[exercise.options,
  shuffleSeed]`). It sends the original index, and `GameShell.tsx` shows
  `explanations[result.response.index]`. That mapping is correct for one fixed order.
- In `src/screens/Play.tsx`, the set screen passes
  `shuffleSeed={attemptSeed(slotTask, q.exercise.id, (session.ordinals.get(slot) ?? 0) + 1, session.day)}`.
  `session.ordinals` is a mutable Map that `onResult` updates (around line 873). The
  `GameShell` key (`${saveKey}:${q.source}:${q.exercise.id}`) does not include the seed. Any
  change to the seed's inputs while one question is shown re-orders the options of the
  mounted question in place, under the learner's finger. The single-task screen (around
  line 491) passes a seed built from `loadDay`.

## Investigate, at least

1. Re-render: can `shuffleSeed` (ordinal, `session.day`, `slotTask`, `loadDay`) change while
   one question is visible and unanswered? Examples: an async load finishing after first
   paint, a resumed set, a day-change re-render, the same exercise asked again in one set.
2. Fast clicks: two quick clicks on two different options before the step changes.
   `onAnswer` overwrites `pending.current`. The confidence step and the save must use the
   first click only, and the explanation shown must match the recorded response.
3. Stale state between questions: after "continue", can the next question briefly
   render with the previous question's `result`, `explanations`, `step` or seed?
   (`GameShell` state is keyed. Check that every path remounts or resets it.)

## Required behaviour

- The displayed option order of one shown question is fixed from first paint until the
  learner leaves it. It may depend only on values fixed for that question (for example,
  freeze the order at mount). A re-render never re-orders it.
- Only the first answer of a question counts. Later clicks before the step changes do
  nothing.
- The feedback and explanation always match the recorded response, and the recorded
  response is the option the learner clicked.
- Keep deterministic shuffling: the same attempt gives the same order after a reload.

## Tests

- ChoiceBody/GameShell: rerender with a different `shuffleSeed` before answering. The DOM
  order is unchanged, and clicking an option by its text shows that option's explanation.
- A double click on two different options records only the first, and the explanation
  matches it.
- The set screen (`Play.tsx`): answer a choice question, continue, and answer the next
  one. Each time, the explanation matches the clicked option's text, for several
  questions in a row.
- Each test fails without your fix, where the bug was real. Say in the report which ones
  were real and which are guards.

## Report

The root cause or causes, with file and line, and whether each was real or only
possible.
