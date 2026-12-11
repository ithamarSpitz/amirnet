---
id: S07-T7
stage: 4
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S07-T6
allowed_paths:
  - src/screens/Simulation.tsx
  - src/screens/simulation.test.tsx
  - src/locales/he/simulation.json
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A Simulation screen runs a full core simulation: preflight, timed sections with no aids,
and an error analysis at the end.

## Background

Spec §8: before starting show profile, instructions, time scope and the practice versus
readiness difference; during a test no translation, hint, learning transcript,
immediate feedback or answers; the clock can be shown or hidden; flagging; going back
within a section; move on only when all are answered; readiness is desktop only by user
confirmation plus technical info. DEC-31 (core sections only; no listening). S07-T6
`createSimSession` in `src/sim/simSession.ts` gives state and commands; S07-T4
`formatRatio` in `src/sim/report.ts`, `readinessDeviceOk` in `src/sim/engine.ts`.
Strings come from `t()`, which loads every `src/locales/he/*.json`.

## Decisions (do not reopen)

0. New files: `src/screens/Simulation.tsx`, `src/screens/simulation.test.tsx`,
   `src/locales/he/simulation.json` (`simulation.*` keys).
1. `Simulation({ store, bank, onDone, finePointer? })`. `bank` may be `null` (no
   reviewed bank): show a "no simulation available yet" message. `finePointer`
   defaults to `matchMedia("(pointer: fine)").matches` when available, else false.
2. Preflight: the six sections with question counts and minutes (39 minutes, 23
   questions, core sections only), short instructions, a choice of practice or
   readiness. Readiness needs a checked "I am on a computer and will not use help"
   box and `readinessDeviceOk`; otherwise the readiness choice is disabled with the
   reason. Start calls `begin()`.
3. In a section: section number of 6, the passage (reading) and question stem in an
   element with `dir="ltr"` and `lang="en"`, four options as radio buttons, a flag
   toggle, question buttons for the section showing answered and flagged marks, a
   clock with a show/hide toggle (hidden still auto-expires), move-on disabled until
   all are answered, and pause (readiness: warns that pausing makes it practice).
   Nothing shows whether an answer is right.
4. Finished: per section and per type-and-level rows with `formatRatio` branching and
   conditional values (`null` shown as "not measured"), then each wrong or unanswered
   item with the stem, the chosen and the right option and the Hebrew explanation. A
   readiness run says whether it counts for readiness and, if not, why. A done button
   calls `onDone`.
5. `no_inventory` shows a message that no fresh simulation is available and nothing is
   repeated.
6. Brief-check answers:
   - The screen calls `begin(mode)` with the preflight choice; a resumed session keeps its own mode.
   - `state.section` is the bank `SimSection` (S07-T6).
   - The confirmation box only enables readiness; nothing else is recorded.
   - After answering, stay on the same question. The clock is shown by default.
   - The readiness verdict line shows only for readiness runs.
   - Add an exit control in a section: a first click shows an in-page confirm button (never a browser dialog); the confirm calls `abandon()`.

## Acceptance criteria

1. `simulation.test.tsx` (jsdom, memory sim store, fixture bank, fake timers): start
   practice, answer all of section 1, move on; move-on is disabled with an unanswered
   question; no correctness text appears during a section.
2. Hiding the clock removes the time text, and expiry still moves to the next section.
3. Readiness is disabled without the confirmation box or with `finePointer: false`.
4. A finished run shows `3/6`-style ratios and the Hebrew explanation of a wrong item;
   `bank={null}` shows the unavailable message.
5. Option and stem text has `dir="ltr"`; no `.tsx` file contains Hebrew.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
