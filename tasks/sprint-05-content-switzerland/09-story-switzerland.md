---
id: S05-T9
stage: 4
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S05-T3
  - S05-T4
  - S05-T5
  - S05-T6
  - S05-T7
  - S05-T8
allowed_paths:
  - content/countries/switzerland/story.json
  - content/countries/switzerland/he/story.json
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Switzerland has its story: an opening, four chapters that group the six content batches
into short learning stations, and a closing summary for the saved journal page. It waits
for cross-provider review like the batches.

## Background

DEC-08 in `docs/decisions.md`: one fixed story; an old English-language travel journal
leads the learner through the countries; each country has an opening, 3–5 chapters of
short learning stations, a summary task, a gate test and a saved journal page. Story
progress never depends on score. DEC-29/DEC-30: content stays hidden until a different
provider's review passes. S05-T2 defined the story format and a placeholder
`content/countries/switzerland/story.json`; S05-T3..T8 wrote batches `ch-b01`..`ch-b06`
in `content/countries/switzerland/batches/` with Hebrew titles in `he/`. Read them to
build the chapters. `countryPackProblems("switzerland")` in
`src/content/countryPack.ts` checks story references and runs in `npm test`.

## Decisions (do not reopen)

1. `story.json`: `countryId` `"switzerland"`, `version` 1, `review_status`
   `"pending_cross_provider"`. `opening` and `summary` are original English passages of
   80–150 words in the journal's voice (a traveller reading an old journal). Each
   passage uses at least five lemmas taught in the batches.
2. Four chapters, ids `ch-c1`..`ch-c4`, in this order of batches: c1 `ch-b01`,
   `ch-b02`; c2 `ch-b03`; c3 `ch-b04`, `ch-b05`; c4 `ch-b06`. Each has a 60–120-word
   English `passage` that sets its scene (arrival by train, a mountain village, a
   watchmaker's workshop and lake town, a university museum).
3. Each chapter's stations (ids `<chapterId>-s<n>`) hold 4–8 exercise ids from that
   chapter's batches. Every exercise of every batch appears in exactly one station.
   Within a station, exercises of the same sense are not adjacent.
4. `content/countries/switzerland/he/story.json` has a short Hebrew title for every chapter and station.
5. Brief-check answers: chapter c4 may have up to 30 stations. Lemmas count in
   inflected forms but must be included senses; each chapter passage also uses at least
   three. The summary mentions the saved journal page, not the gate. "Not adjacent"
   applies within a station and where possible; vary station sizes within 4–8 to help.

## Acceptance criteria

1. Every exercise id in the six batches appears in exactly one station, and every
   station has 4–8 exercises.
2. The four chapters list the batches as in Decision 2.
3. `opening` and `summary` are 80–150 words; chapter passages are 60–120 words; all
   English, no Hebrew.
4. `countryPackProblems("switzerland")` returns no problem.
5. `review_status` is `pending_cross_provider`.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If a batch has a problem, stop and report it
  rather than editing the batch.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Never set `review_status` to `passed`. Original text only.
- Do not commit; the harness owns commits.
