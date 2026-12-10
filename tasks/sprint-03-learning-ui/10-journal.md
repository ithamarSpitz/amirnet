---
id: S03-T10
stage: 3
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T2
  - S03-T4
  - S03-T5
allowed_paths:
  - src/screens/Journal.tsx
  - src/screens/Journal.test.tsx
  - src/locales/he/journal.json
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The Journal screen shows the four countries of the route, which are open, and for the
active country exactly what is still missing before its gate opens, including when the
next delayed check becomes possible.

## Background

`docs/spec/07-screens-and-ui-states.md` (Journal row): unlocked chapters, active
chapter, what is missing to pass; states locked with reason, future checks, missing
content. `docs/spec/05-algorithms.md` §5.2: a country opens only when every mandatory
unit is verified (ever verified valid) and its other conditions hold; it never closes
again; never unlock on time alone. DEC-07 in `docs/decisions.md`: route Switzerland →
England → Italy → Japan; the first country is open from the start. Only Switzerland has
(sample) content now. Read-only modules: `evaluateGate` (`src/core/gate.ts`, returns
eligibility and missing units with reasons and `nextCheckEarliest`), `evaluateSense`
(`src/core/mastery.ts`), `LearningStore` (`src/data/learningStore.ts`),
`createMemoryStore` (`src/data/memoryStore.ts`), `SamplePack` and `loadSamplePack`
(`src/content/samplePack.ts`), `t` (`src/i18n/index.ts`).

## Decisions (do not reopen)

0. New files: `src/screens/Journal.tsx`.
1. `Journal({ store, packs })` where `packs: Record<string, SamplePack>` keyed by country
   id. Countries in route order; a country is open if it is first or appears in
   `store.listUnlocks()`.
2. The active country is the last open one. If it has a pack, the screen runs
   `evaluateGate` with all its sense ids as mandatory, sense results from
   `evaluateSense` on the store's events at `store.serverNow()`, conditions `{ grammar:
   true, skills: true, story: true }` (other gate conditions come later), and the
   unlock log; it lists each missing sense by English lemma with its reason in words
   and, when known, the earliest next check time formatted in Asia/Jerusalem. A country
   with no pack shows "content not ready".
3. The Journal never calls `recordUnlock`; unlocking belongs to the play flow (a later
   task). Locked countries show a reason in words, not only a lock icon.
4. All UI strings come from `t()` with keys in `src/locales/he/journal.json`
   (`journal.*`), including the four country names.

## Acceptance criteria

1. `src/screens/Journal.test.tsx` (jsdom, memory store, sample pack for Switzerland):
   with no evidence, Switzerland is open and active, the other three are locked with a
   reason, and all six lemmas are listed as missing.
2. After initial evidence for one sense, that sense shows its earliest next check time.
3. With `switzerland` in the unlock log, England becomes active and shows "content not
   ready".
4. A spy store proves the Journal calls no write method.
5. Lemmas appear in `[lang="en"]` elements; no `.tsx` file contains Hebrew characters.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No unlock on time alone; no new dependencies; Hebrew only in
  `src/locales/he/journal.json`.
- Do not commit; the harness owns commits.
