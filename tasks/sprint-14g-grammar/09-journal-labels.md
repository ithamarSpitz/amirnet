---
id: S14g-T9
stage: 1
model_class: worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/locales/he/journal.json
  - src/screens/Journal.tsx
  - src/screens/Journal.test.tsx
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

The Journal's two word counts stop looking contradictory: the conditions bar counts
meanings (senses) and says so, the missing list counts words (lemmas) and says so
(operator, after S13b).

## Background

After S13b a new learner sees the conditions bar "0 out of 164 words"
(`journal.conditions.wordsValue`, counting senses, `Journal.tsx` around line 199) next to
the missing list "not yet started: 143 words" (`journal.missing.notStartedCount`,
counting distinct lemmas). Both numbers are right; only the labels are unclear.

## Decisions (do not reopen)

1. Counts do not change. Only Hebrew texts change: the bar's label and value
   (`journal.conditions.words`, `journal.conditions.wordsValue`) speak of meanings
   (the Hebrew word for word meanings), and the list's texts
   (`journal.missing.notStartedCount`, `journal.missing.showAll`) keep speaking of
   words. If a key is reworded, keep its name.
2. The bar gets a short muted note under it (new key `journal.conditions.meaningsNote`)
   saying that a word with two meanings counts twice there.
3. Update `Journal.test.tsx` only where it reads changed text; same meaning.

## Acceptance criteria

1. A test shows the note under the bar and the unchanged counts.
2. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged; `npm run lint`,
   `npm run typecheck`, `npm test`, `npm run check:hebrew`, `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`. Hebrew only in `src/locales/he/**`.
- Do not commit; the harness owns commits.
