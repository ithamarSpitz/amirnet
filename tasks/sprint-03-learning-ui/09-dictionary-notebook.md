---
id: S03-T9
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
  - src/screens/Dictionary.tsx
  - src/screens/Notebook.tsx
  - src/screens/reference.test.tsx
  - src/locales/he/reference.json
context:
  - architecture
  - decisions
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The learner can look up a word in English or Hebrew and see its senses, gloss, example
and learning state, and can open a notebook of grammar rules, without either screen
creating new learning.

## Background

`docs/spec/07-screens-and-ui-states.md`: Dictionary — search by language, senses, state;
states empty, not found, no new learning. Notebook — rules, state, explanations; states
empty, not yet learned. DEC-03 in `docs/decisions.md`: Hebrew UI strings live in
`src/locales/he/**`; English text is shown with `lang="en" dir="ltr"`; Hebrew glosses and
rule texts come from the content pack's Hebrew file. Read-only modules: `SamplePack`
and `loadSamplePack` (`src/content/samplePack.ts`: senses with `id`, `lemma`, `pos`,
`example`, `gloss`; rules with `id`, `senseIds`, `exerciseIds`, `title`, `body`),
`LearningStore` (`src/data/learningStore.ts`), `createMemoryStore`
(`src/data/memoryStore.ts`), `evaluateSense` (`src/core/mastery.ts`), `t`
(`src/i18n/index.ts`).

## Decisions (do not reopen)

0. New files: `src/screens/Dictionary.tsx`, `src/screens/Notebook.tsx`.
1. `Dictionary({ pack, store, initialQuery })`: a labelled search input; matching is
   case-insensitive on `lemma` (prefix) or on `gloss` (substring). Each result shows the
   lemma and example (`lang="en" dir="ltr"`), part of speech, gloss, and the learning
   state from `evaluateSense(events of that sense, await store.serverNow())` as words
   (not seen / learning / waiting for a check / verified / relearning). Empty query shows
   a hint; no match shows "not found". Looking up never calls a store write method.
2. `Notebook({ pack, store })`: one entry per rule with its title and body (Hebrew, from
   the pack) and the related lemmas in English, with a state in words: "not yet learned"
   while any of its senses is `unseen`, "learned" when every sense has
   `everVerifiedValid`, otherwise "in progress". A pack with no rules shows an empty-state message.
3. All UI strings come from `t()` with keys in `src/locales/he/reference.json`
   (`dictionary.*`, `notebook.*`). No Hebrew in `.tsx` files.

## Acceptance criteria

1. `src/screens/reference.test.tsx` (jsdom, sample pack, memory store): searching `rem`
   shows `remote` with its gloss and state "not seen"; searching by part of its Hebrew
   gloss (taken from the loaded pack in the test, not typed literally) finds it too.
2. A query with no match shows the not-found message; an empty query shows the hint.
3. After recording initial evidence for a sense in the memory store, the dictionary
   shows it as waiting for a check (or learning, per `evaluateSense`).
4. A spy store proves the Dictionary and Notebook call no write method.
5. The Notebook shows the `despite-although` rule as not yet learned with both lemmas in
   `[lang="en"]` elements; an empty pack shows the empty state.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No audio yet (later sprint). No new dependencies; Hebrew only in
  `src/locales/he/reference.json`.
- Do not commit; the harness owns commits.
