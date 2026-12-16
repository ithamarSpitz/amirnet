---
id: S08-T5
stage: 2
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S08-T1
allowed_paths:
  - content/countries/england/batches/en-b04.json
  - content/countries/england/he/en-b04.json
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

Content batch `en-b04` teaches NGSL 1.2 ranks 1682–1704 for the England country, with
original exercises that pass every validator, and waits for an independent review (DEC-34).

## Background

DEC-29 and DEC-30 in `docs/decisions.md`: content is written by harness coders, one
batch per brief, from the licensed lists in `content/sources/ngsl-1.2-stats.csv` (CC BY-SA 4.0, attribution in
`content/sources/SOURCES.md`). Each batch stays hidden in the app until a different
provider's review passes. S05-T2 defined the batch format, S08-T1 extended the app to several countries, and
`countryPackProblems("england")` in `src/content/countryPack.ts`; its test runs in
`npm test`. The sample pack (`content/samples/switzerland.json`,
`content/samples/he/switzerland.json`) is the model for style, shapes and Hebrew
explanations. Templates: `suitcase` = match, `word_factory` = typed, `archive` and `cafe`
= choice (`src/games/GameShell.tsx`). Recall evidence must be a typed exercise
(`src/core/grading.ts`). DEC-12: original items only, never NITE material. The story is a
young traveller following an old English travel journal, now through England: a
port arrival, rail journeys, a university town and its library, a canal, a coastal
village, markets, weather and maps.

Entries in this batch (rank lemma): 1682 joint, 1683 compete, 1684 poll, 1685 weak, 1686 faith, 1687 reduction, 1688 reserve, 1689 complaint, 1690 bore, 1691 mission, 1692 somehow, 1693 tone, 1694 neighborhood, 1695 passenger, 1696 justice, 1697 phase, 1698 thin, 1699 rush, 1700 formal, 1701 religion, 1702 employer, 1703 reject, 1704 latter.

## Decisions (do not reopen)

0. New files: `content/countries/england/batches/en-b04.json` and
   `content/countries/england/he/en-b04.json`.
1. `batchId` `"en-b04"`, `countryId` `"england"`, `version` 1, `review_status`
   `"pending_cross_provider"`, `source` `{ "list": "NGSL 1.2", "ranks": [1682, 1704] }`.
2. `coverage` has one entry per rank above, with the lemma exactly as in the CSV.
   Include every entry useful for the exam; exclude only with a reason from Decision 2. Exclusion reasons: `too_basic`, `technical`, `offensive`, `duplicate`, `over_cap` (Decision 7). Each
   included entry gets one sense, or two when the lemma has two common exam meanings
   (as `decline`: decrease or refuse).
3. Sense ids are `<lemma>-<pos>`, with a `-2` suffix for a second sense (`decline-v-2`).
   Family ids are `<senseId>-f<n>`. Exercise ids are `en-b04-<senseId>-<n>`. Every id is
   lower-case ASCII.
4. Each sense has at least three exercises from different families. At least one is a
   `typed` recall (`word_factory`; `acceptedAnswers` lists the inflections a learner may
   correctly type) and at least one a `choice` comprehension. Across the batch, use all
   four templates. At least a quarter of the choice items are `archive` reading items
   with a 2–4 sentence passage set in the England story and `evidence` offsets pointing to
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
   covering every sentence needed to prove the answer. A `suitcase` match exercise takes its `familyId` from
   its first sense and counts as a family for every sense it lists, but each sense still
   needs at least two single-sense families of its own. Exclusion reason `over_cap` is
   allowed only for the 38-entry cap of `en-b06`.

## Acceptance criteria

1. Both files exist and parse; `review_status` is `pending_cross_provider`.
2. `coverage` lists every rank 1682–1704 exactly once with the CSV lemma.
3. `countryPackProblems("england")` returns no problem (its test passes).
4. Every included sense has 3+ families, a typed recall and a choice comprehension.
5. The English batch file contains no Hebrew characters; `npm run check:hebrew` passes.
6. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Lessons from the Switzerland reviews (apply to every item)

The cross-provider reviews and uncapped sweeps of `ch-b01`..`ch-b06` held back items for
these recurring faults. Check every item against each before finishing:

1. Exactly one defensible answer: no distractor may also fit the stem or passage under a
   natural reading (another sense of the word, a figurative reading, a plausible context).
2. Every distractor is plausible: same part of speech and register, connected to the
   context, and wrong for a reason a learner can see. No absurd or unrelated options.
3. Hebrew feedback states exactly why the answer is right and each distractor wrong,
   claims nothing the passage does not support, and translates the target sense, not
   another sense of the word.
4. An evidence span contains every sentence needed to justify the answer, and nothing
   that points to a different answer.
5. English is natural and grammatical in the stem and in every option once inserted.

## Retry rule (added 2026-12-16 after six failed reviews)

When `content/countries/england/batches/en-b04.json` and `he/en-b04.json` already exist in
the worktree, do not regenerate or rewrite the batch: earlier attempts that rebuilt it
from a script introduced new faults each time. Edit only the items named in the previous
review's findings, fix each one exactly as described, and change any other item only if
it has the same fault. Then check every item in the batch against the five lessons above
and list, in the final report, each flagged id with the change made.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths` (for example the loader rejects a valid batch), stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Never set `review_status` to `passed`. No network, no AI services, no copied text.
- Do not commit; the harness owns commits.
