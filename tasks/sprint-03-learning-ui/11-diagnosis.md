---
id: S03-T11
stage: 3
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T5
  - S03-T6
  - S03-T7
allowed_paths:
  - src/learning/diagnosis.ts
  - src/screens/Diagnosis.tsx
  - src/screens/Diagnosis.test.tsx
  - src/locales/he/diagnosis.json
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

The learner can take a short diagnosis with a confidence question on every item, and
gets a per-skill report that says "not yet measured" whenever the sample is too small,
with no score or forecast.

## Background

`docs/spec/03-learner-journey-and-planning.md` §3.1: the diagnosis asks a confidence
question (knew / hesitated / guessed) before revealing the solution; a guessed correct
answer is not knowledge; skill mastery is never decided from fewer than 5 fresh items;
missing information is marked "not yet measured"; diagnosis answers are not proof of
independence (so they are `practice`, never mastery evidence). DEC-01 and DEC-04 in
`docs/decisions.md`: no score or exemption forecast; deterministic checks only.
Read-only modules: `Skill` and `Exercise` (`src/content/exercise.ts`), `SamplePack`
(`src/content/samplePack.ts`), `recordAnswer` (`src/learning/attempt.ts`), `GameShell`
(`src/games/GameShell.tsx`), `LearningStore` (`src/data/learningStore.ts`),
`createMemoryStore` (`src/data/memoryStore.ts`), `t` (`src/i18n/index.ts`).

## Decisions (do not reopen)

0. New files: `src/screens/Diagnosis.tsx`.
1. `src/learning/diagnosis.ts` exports `DIAGNOSIS_MIN_ITEMS = 5`,
   `diagnosisItems(exercises: Exercise[]): Exercise[]` (the first exercise of each family,
   input order), and `summarizeDiagnosis(results: { skill: Skill; outcome: "correct" |
   "incorrect"; confidence: Confidence | null; aided: boolean }[]): Record<Skill, {
   answered: number; knownIndependently: number; status: "measured" | "not_measured" }>`
   covering all five skills. `knownIndependently` counts correct, unaided answers whose
   confidence is not `guessed`; `status` is `measured` only when `answered >= 5`.
2. `Diagnosis({ store, pack, onDone })` runs `diagnosisItems(pack.exercises)` one by one
   in `GameShell` with `askConfidence` true and the pack's glosses and explanations; each
   result goes through `recordAnswer` with `taskId` `diagnosis`, phase `practice`,
   ordinal 1 and a fresh `crypto.randomUUID()` operation id. The learner may stop at any
   time; the report covers the answered items.
3. The report lists each skill in Hebrew with "answered N" and either "known
   independently K of N" (measured) or "not yet measured" — no percentage, score or
   prediction. A finish button calls `onDone`.
4. All UI strings come from `t()` with keys in `src/locales/he/diagnosis.json`
   (`diagnosis.*`), including the five skill names.

## Acceptance criteria

1. `src/screens/Diagnosis.test.tsx`: `summarizeDiagnosis` marks a skill with 4 answers
   `not_measured` and with 5 `measured`; a guessed or aided correct answer does not count
   as known independently.
2. `diagnosisItems` returns one exercise per family in input order.
3. Rendering `Diagnosis` with the sample pack and a memory store, answering one item
   records exactly one `practice` attempt and creates no evidence events.
4. Stopping after two items shows the report with every skill "not yet measured" and no
   digits followed by `%`.
5. No `.tsx` file contains Hebrew characters.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No score, percentage or forecast. No new dependencies; Hebrew only in
  `src/locales/he/diagnosis.json`.
- Do not commit; the harness owns commits.
