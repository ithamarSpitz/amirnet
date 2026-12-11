---
id: S05-T7
stage: 3
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S05-T2
allowed_paths:
  - content/countries/switzerland/batches/ch-b05.json
  - content/countries/switzerland/he/ch-b05.json
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Content batch `ch-b05` teaches NGSL 1.2 ranks 1592–1612 for the Switzerland country, with
original exercises that pass every validator, and waits for a cross-provider review.

## Background

DEC-29 and DEC-30 in `docs/decisions.md`: content is written by harness coders, one
batch per brief, from the licensed lists in `content/sources/ngsl-1.2-stats.csv` (CC BY-SA 4.0, attribution in
`content/sources/SOURCES.md`). Each batch stays hidden in the app until a different
provider's review passes. S05-T2 defined the batch format and
`countryPackProblems("switzerland")` in `src/content/countryPack.ts`; its test runs in
`npm test`. The sample pack (`content/samples/switzerland.json`,
`content/samples/he/switzerland.json`) is the model for style, shapes and Hebrew
explanations. Templates: `suitcase` = match, `word_factory` = typed, `archive` and `cafe`
= choice (`src/games/GameShell.tsx`). Recall evidence must be a typed exercise
(`src/core/grading.ts`). DEC-12: original items only, never NITE material. The story is a
young traveller following an old English travel journal through Switzerland: trains,
mountain villages, lakes, a watchmaker's workshop, a museum, weather and maps.

Entries in this batch (rank lemma): 1592 empty, 1593 commission, 1594 unique, 1595 association, 1596 instrument, 1597 investor, 1598 practical, 1599 tea, 1600 lovely, 1601 soft, 1602 row, 1603 youth, 1604 lock, 1605 fuel, 1606 expectation, 1607 employment, 1608 celebrate, 1609 sexual, 1610 shoulder, 1611 breath, 1612 increasingly.

## Decisions (do not reopen)

0. New files: `content/countries/switzerland/batches/ch-b05.json` and
   `content/countries/switzerland/he/ch-b05.json`.
1. `batchId` `"ch-b05"`, `countryId` `"switzerland"`, `version` 1, `review_status`
   `"pending_cross_provider"`, `source` `{ "list": "NGSL 1.2", "ranks": [1592, 1612] }`.
2. `coverage` has one entry per rank above, with the lemma exactly as in the CSV.
   Include every entry useful for the exam; exclude only with a reason from Decision 2. Exclusion reasons: `too_basic`, `technical`, `offensive`, `duplicate`, `over_cap` (Decision 7). Each
   included entry gets one sense, or two when the lemma has two common exam meanings
   (as `decline`: decrease or refuse).
3. Sense ids are `<lemma>-<pos>`, with a `-2` suffix for a second sense (`decline-v-2`).
   Family ids are `<senseId>-f<n>`. Exercise ids are `ch-b05-<senseId>-<n>`. Every id is
   lower-case ASCII.
4. Each sense has at least three exercises from different families. At least one is a
   `typed` recall (`word_factory`; `acceptedAnswers` lists the inflections a learner may
   correctly type) and at least one a `choice` comprehension. Across the batch, use all
   four templates. At least a quarter of the choice items are `archive` reading items
   with a 2–4 sentence passage set in the Swiss story and `evidence` offsets pointing to
   the sentence that proves the answer.
5. Each sense has an `example` sentence set in the story. English text is natural and
   level-appropriate: no quoted dictionary definitions, no NITE items. Distractors are
   plausible, single-answer and grammatical where the item is about meaning.
6. The Hebrew file has a short batch `title`, a gloss per sense (the meaning in this
   sense, not a list of all meanings), and for every choice exercise one Hebrew
   explanation per option saying why it is right or wrong. A grammar `rules` entry is
   optional; add one only when two senses in the batch are commonly confused.
7. Brief-check answers: the sense id's part-of-speech code is short (`n`, `v`, `adj`,
   `adv`, `prep`, `conj`, `pron`, `det`) while the sense's `pos` field keeps the full
   word, as in the sample pack. `too_basic` is for words a learner at this level surely
   knows; at these ranks most words are included. The Hebrew file has no `stations`
   key. `evidence` offsets are character offsets into `passage`, `end` exclusive,
   covering the proving sentence. A `suitcase` match exercise takes its `familyId` from
   its first sense and counts as a family for every sense it lists, but each sense still
   needs at least two single-sense families of its own. Exclusion reason `over_cap` is
   allowed only for the 38-entry cap of `ch-b06`.
8. Every typed recall prompt has exactly one natural answer. Besides the first letter,
   it gives a short English meaning cue for the sense, for example "We had a ___ evening
   by the lake. (adjective, starts with l: very pleasant)". `acceptedAnswers` lists only
   inflections of the target, never rival words. (Earlier attempts failed review on
   `lovely`, `practical`, `unique` and `increasingly`.) Evidence offsets cover the
   sentence that actually proves the answer.
9. Include rank 1609 `sexual` (`sexual-adj`) as a neutral academic word, for example
   "sexual reproduction" in a plant or biology context at a museum or university. Keep
   every sentence neutral and level-appropriate. `offensive` is only for slurs or vulgar
   words. `evidence` spans must include the sentence that uses the target word, and
   also the proving sentence when that is a different one (for example
   `ch-b05-lovely-adj-2`). Keep the rest of the current work, which already passed
   review on every other point.

## Acceptance criteria

1. Both files exist and parse; `review_status` is `pending_cross_provider`.
2. `coverage` lists every rank 1592–1612 exactly once with the CSV lemma.
3. `countryPackProblems("switzerland")` returns no problem (its test passes).
4. Every included sense has 3+ families, a typed recall and a choice comprehension.
5. The English batch file contains no Hebrew characters; `npm run check:hebrew` passes.
6. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths` (for example the loader rejects a valid batch), stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Never set `review_status` to `passed`. No network, no AI services, no copied text.
- Do not commit; the harness owns commits.
