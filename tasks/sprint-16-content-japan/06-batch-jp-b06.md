---
id: S16-T6
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/japan/batches/jp-b06.json
  - content/countries/japan/he/jp-b06.json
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

Content batch `jp-b06` teaches NAWL 1.2 ranks 181–240 for the Japan country, with
original exercises that pass every validator, and waits for an independent review (DEC-34).

## Background

DEC-29 and DEC-30 in `docs/decisions.md`: content is written by harness coders, one
batch per brief, from the licensed lists in `content/sources/nawl-1.2-stats.csv` (CC BY-SA 4.0, attribution in
`content/sources/SOURCES.md`). Each batch stays hidden in the app until a different
provider's review passes. S05-T2 defined the batch format, S08-T1 made the app load any country under `content/countries/`, and
`countryPackProblems("japan")` in `src/content/countryPack.ts`; its test runs in
`npm test`. The sample pack (`content/samples/switzerland.json`,
`content/samples/he/switzerland.json`) is the model for style, shapes and Hebrew
explanations. Templates: `suitcase` = match, `word_factory` = typed, `archive` and `cafe`
= choice (`src/games/GameShell.tsx`). Recall evidence must be a typed exercise
(`src/core/grading.ts`). DEC-12: original items only, never NITE material. The story is a
young traveller following an old English travel journal, now through Japan: a
ferry to a busy port, fast trains inland, an old capital with temples and quiet
gardens, a mountain village with hot springs and rice terraces, a fishing harbour,
sudden snow and old maps.

Entries in this batch (rank lemma): 181 fraction, 182 estimation, 183 nonlinear, 184 deviation, 185 compact, 186 diagram, 187 tropical, 188 morphology, 189 thereby, 190 syntax, 191 defect, 192 separation, 193 convergence, 194 sufficiently, 195 valid, 196 interface, 197 radiation, 198 vertical, 199 embed, 200 acute, 201 utility, 202 complement, 203 leaf, 204 verbal, 205 aggregate, 206 equality, 207 corpus, 208 organ, 209 gradient, 210 methodology, 211 entity, 212 tumor, 213 fiber, 214 paradigm, 215 psychology, 216 infinite, 217 diverse, 218 diagnostic, 219 continuity, 220 variability, 221 outer, 222 notation, 223 probe, 224 migration, 225 mathematical, 226 likelihood, 227 comparable, 228 magnitude, 229 array, 230 inclusion, 231 emission, 232 inference, 233 non, 234 consciousness, 235 simultaneously, 236 disturbance, 237 hierarchy, 238 rotation, 239 validity, 240 periodic.

## Decisions (do not reopen)

0. New files: `content/countries/japan/batches/jp-b06.json` and
   `content/countries/japan/he/jp-b06.json`.
1. `batchId` `"jp-b06"`, `countryId` `"japan"`, `version` 1, `review_status`
   `"pending_cross_provider"`, `source` `{ "list": "NAWL 1.2", "ranks": [181, 240] }`.
2. `coverage` has one entry per rank above, with the lemma exactly as in the CSV.
   Keep at most 38 entries: those a general academic reader meets across fields. Exclude discipline-specific terms (for example `ion`, `electron`, `theorem`) with reason `technical`. Exclusion reasons: `too_basic`, `technical`, `offensive`, `duplicate`, `over_cap` (Decision 7). Each
   included entry gets one sense, or two when the lemma has two common exam meanings
   (as `decline`: decrease or refuse).
3. Sense ids are `<lemma>-<pos>`, with a `-2` suffix for a second sense (`decline-v-2`).
   Family ids are `<senseId>-f<n>`. Exercise ids are `jp-b06-<senseId>-<n>`. Every id is
   lower-case ASCII.
4. Each sense has at least three exercises from different families. At least one is a
   `typed` recall (`word_factory`; `acceptedAnswers` lists the inflections a learner may
   correctly type) and at least one a `choice` comprehension. Across the batch, use all
   four templates. At least a quarter of the choice items are `archive` reading items
   with a 2–4 sentence passage set in the Japan story and `evidence` offsets pointing to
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
   allowed only for the 38-entry cap of `jp-b06`.

## Acceptance criteria

1. Both files exist and parse; `review_status` is `pending_cross_provider`.
2. `coverage` lists every rank 181–240 exactly once with the CSV lemma.
3. `countryPackProblems("japan")` returns no problem (its test passes).
4. Every included sense has 3+ families, a typed recall and a choice comprehension.
5. The English batch file contains no Hebrew characters; `npm run check:hebrew` passes.
6. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Lessons from the Switzerland, England and Italy reviews (apply to every item)

The cross-provider reviews and uncapped sweeps of `ch-b01`..`ch-b06`, `en-b01`..`en-b06` and `it-b01`..`it-b06` held back items for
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
6. Options stay correct in any order: choice options are shuffled on every attempt
   (DEC-35 item 03), so no option names a letter or position, and none is "all/none/both
   of the above".
7. Every typed recall prompt has exactly one natural answer. Besides the first letter,
   it gives a short English meaning cue for the sense, for example "We had a ___ evening
   by the lake. (adjective, starts with l: very pleasant)". `acceptedAnswers` lists only
   inflections of the target, never rival words; when British and American spellings
   differ, the British spelling comes first.

8. No common synonym fits a typed cue together with its first letter. The Italy sweep held
   back `implement` ("a tool used for a task" also fits "instrument") and `attach`
   ("fasten one thing to another" also fits "affix"). Make the cue specific enough
   to rule out rivals.
9. Hebrew explanations are grammatical (for example number and gender agreement:
   twelve maps is feminine) and quote the option they explain exactly.
10. Stems and passages describe the world correctly (Italy: rain does not make steps
   "smooth") and never assume a detail the passage does not give (for example a
   person's gender).

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths` (for example the loader rejects a valid batch), stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Never set `review_status` to `passed`. No network, no AI services, no copied text.
- Do not commit; the harness owns commits.
