---
id: S08-T8
stage: 3
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S08-T2
  - S08-T3
  - S08-T4
  - S08-T5
  - S08-T6
  - S08-T7
allowed_paths:
  - content/countries/england/story.json
  - content/countries/england/he/story.json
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

England has its story: an opening, four chapters that group the six content batches
into short learning stations, and a closing summary for the saved journal page. It waits
for cross-provider review like the batches.

## Background

DEC-08 in `docs/decisions.md`: one fixed story; an old English-language travel journal
leads the learner through the countries; each country has an opening, 3–5 chapters of
short learning stations, a summary task, a gate test and a saved journal page. Story
progress never depends on score. DEC-29/DEC-30: content stays hidden until a different
provider's review passes. S05-T2 defined the story format; S08-T1 wrote a placeholder
`content/countries/england/story.json`; S08-T2..T7 wrote batches `en-b01`..`en-b06`
in `content/countries/england/batches/` with Hebrew titles in `he/`. Read them to
build the chapters. `countryPackProblems("england")` in
`src/content/countryPack.ts` checks story references and runs in `npm test`.

## Decisions (do not reopen)

1. `story.json`: `countryId` `"england"`, `version` 1, `review_status`
   `"pending_cross_provider"`. `opening` and `summary` are original English passages of
   80–150 words in the journal's voice (a traveller reading an old journal). Each
   passage uses at least five lemmas taught in the batches.
2. Four chapters, ids `en-c1`..`en-c4`, in this order of batches: c1 `en-b01`,
   `en-b02`; c2 `en-b03`; c3 `en-b04`, `en-b05`; c4 `en-b06`. Each has a 60–120-word
   English `passage` that sets its scene (arrival at a port and a rail journey, a
   university town and its library, a canal and a coastal village, a city museum).
3. Each chapter's stations (ids `<chapterId>-s<n>`) hold 4–8 exercise ids from that
   chapter's batches. Every exercise of every batch appears in exactly one station.
   Within a station, exercises of the same sense are not adjacent.
4. `content/countries/england/he/story.json` has a short Hebrew title for every chapter and station.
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
4. `countryPackProblems("england")` returns no problem.
5. `review_status` is `pending_cross_provider`.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If a batch has a problem, stop and report it
  rather than editing the batch.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Never set `review_status` to `passed`. Original text only.
- Do not commit; the harness owns commits.
