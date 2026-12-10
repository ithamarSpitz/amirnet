---
id: S03-T5
stage: 2
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S03-T1
allowed_paths:
  - content/samples/switzerland.json
  - content/samples/he/switzerland.json
  - src/content/samplePack.ts
  - src/content/samplePack.test.ts
context:
  - architecture
  - decisions
  - docs/spec/14-approved-prototype-and-review.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A small, original Switzerland sample pack (English exercises plus a separate Hebrew file
of glosses, explanations and titles) loads as one typed `SamplePack` and passes its own
validator, so every learning screen can run before the real content exists.

## Background

`docs/spec/14-approved-prototype-and-review.md` §14.2: the approved Switzerland sample,
"The Lost Railway": a journal page, a station notice, the guide's lesson on `despite` vs
`although`, a letter from the village. DEC-08, DEC-11 and DEC-12 in
`docs/decisions.md`: content is original (never copied from NITE or any exam), written
at build time and validated. DEC-03: English text in the main file; Hebrew only under
`content/**/he/**`. S03-T1 added `Exercise`, `Skill`, `Template` in
`src/content/exercise.ts` and `exerciseProblems` in `src/core/grading.ts` (read only).
Real country packs come in a later sprint; this pack is a development and demo fixture.

## Decisions (do not reopen)

1. `content/samples/switzerland.json`: `{ "packId": "sample-switzerland-v1",
   "countryId": "switzerland", "senses": [{ "id", "lemma", "pos", "example" }],
   "rules": [{ "id", "senseIds", "exerciseIds" }], "stations": [{ "id", "exerciseIds" }],
   "exercises": [Exercise] }`. Six senses: `remote` (adjective), `despite`
   (preposition), `although` (conjunction), `reliable` (adjective), `delay` (noun),
   `cancel` (verb). One rule `despite-although`. Four stations following §14.2.
2. Every sense has at least three exercises in three different families: one
   comprehension (`choice` or `match`) and two recall (`typed`). At least one exercise
   uses each template (`suitcase` with `match`, `cafe` and `archive` with `choice`,
   `word_factory` with `typed`); the archive exercise has a `passage` and `evidence`.
   Licence on every exercise: `{ "source": "amirnet-original", "licence": "original",
   "attribution": "AmirNet" }`.
3. `content/samples/he/switzerland.json`: `{ "glosses": { senseId: text }, "rules": {
   ruleId: { "title", "body" } }, "stations": { stationId: title }, "explanations": {
   exerciseId: [one text per option] } }` for every sense, rule, station and choice
   exercise. Natural Hebrew.
4. `src/content/samplePack.ts` exports `type SamplePack` (the merged shape: senses with
   `gloss`, rules with `title` and `body`, stations with `title`, exercises, and
   `explanations`), `loadSamplePack(): SamplePack` (static JSON imports) and
   `packProblems(pack: SamplePack): string[]`.
5. `packProblems` reports: duplicate ids (sense, exercise, station, rule); any
   `exerciseProblems` result; a missing gloss, rule text, station title or explanation
   list; an explanation list whose length differs from `options`; a station or rule
   naming an unknown exercise or sense; a sense with fewer than three families or
   without both evidence types.
6. Tasks listed in `depends_on` are merged before this task starts; use their modules and do not recreate them.

## Acceptance criteria

1. `src/content/samplePack.test.ts`: `packProblems(loadSamplePack())` is `[]`.
2. The pack has six senses and at least one exercise per template, and the archive
   exercise's evidence slice is non-empty text of its passage.
3. Removing one gloss, or one option's explanation, from a copy makes `packProblems`
   name the missing item.
4. A copy where one sense has only two families is reported.
5. `npm run check:hebrew` passes: Hebrew appears only in
   `content/samples/he/switzerland.json`.
6. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- All text is original; nothing copied from NITE or any published exam. No new
  dependencies.
- Do not commit; the harness owns commits.
