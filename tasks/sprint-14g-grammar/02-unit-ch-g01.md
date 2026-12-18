---
id: S14g-T2
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S14g-T1
allowed_paths:
  - content/countries/switzerland/grammar/ch-g01.json
  - content/countries/switzerland/he/ch-g01.json
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
  - docs/spec/02-exam-profile.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Grammar unit `ch-g01` teaches parts of speech and word order (spec §4.2 stage 1) for Switzerland, with
original rules and exercises that pass every validator, and waits for the item sweep.

## Background

DEC-36 in `docs/decisions.md` and the grammar unit format from S14g-T1 (read
`src/content/grammar.ts` and its use in `src/content/countryPack.ts`; follow the
format exactly as implemented there). Spec §4.2: a lesson is a short explanation, two
contrasting examples, focused practice and mixed practice; explaining the rule in
words is not required if the learner applies it in new situations; a style choice is
never presented as a grammar rule. The exam's grammar section is grammar in context
(§2, `docs/spec/02-exam-profile.md`), and word forms are practised in the Word Factory
(§6). DEC-12: original items only, never NITE material. Typed answers are graded by
`normalizeAnswer` (`src/core/grading.ts:3-11`): trim, lower case, quotes and spaces
standardised, one final `.!?` removed; nothing else is forgiven, and a wrong answer
shows `acceptedAnswers[0]` as the correct one (S14g-T8 turns this on for grammar). Options are shuffled on every attempt
(DEC-35 item 03). Story setting: a young traveller follows an old English travel journal through Switzerland: trains, mountain villages, lakes, a watchmaker's workshop, a museum, weather and maps. Read the switzerland vocabulary batches
(`content/countries/switzerland/batches/*.json`) for the story's style and reuse their
words where they fit.

## Decisions (do not reopen)

1. New files `content/countries/switzerland/grammar/ch-g01.json` and
   `content/countries/switzerland/he/ch-g01.json`. `unitId` `"ch-g01"`, `countryId`
   `"switzerland"`, `version` 1, `stage` 1, `review_status`
   `"pending_cross_provider"`, `excluded_by_review` `[]`.
2. Rules, in this order (rule id `ch-g01-<slug>`), each with its scope; anything
   outside the scope is not tested:
   - `ch-g01-word-order`: nothing comes between the verb and its object, and at the end of a sentence place comes before time (We reached the station at noon). A time phrase may also open the sentence (At noon we reached the station), so that order is never a distractor. Typed items list the gap's words out of order in brackets, e.g. `(at noon / the station)`. Single-word adverbs belong to `adverb-position`, questions to `questions`.
   - `ch-g01-adverb-position`: test only two errors: an adverb between the verb and its object, and a frequency adverb before a form of `be` instead of after it. Frequency items use always / never / rarely in mid position with no auxiliary verbs. Options place an -ly adverb only between the verb and the object or at the end of the clause, never before the verb or at the start of the sentence; typed items list the gap's words out of order in brackets. All options use the same adverb form, so `adjective-adverb` is not tested here.
   - `ch-g01-adjective-adverb`: an adjective describes a noun and follows linking verbs (a slow train, the soup tastes good); an -ly adverb describes a verb (the train moved slowly). Never use well/good after feel/look, and never fast, hard, late, hardly or lately as targets.
   - `ch-g01-questions`: questions with an auxiliary: do/does/did + base verb, inversion with `be` and modals, the wh-word first (Where did you buy the map?). Questions with who/what as the subject are out of scope and never used as items.
3. Examples: each rule has exactly two correct English example sentences set in the
   story. When the confused form is always wrong (order, agreement, prepositions,
   negation, questions), the two sentences differ in the deciding feature (The map of
   the valleys is old. / The maps of the valley are old.); otherwise they show the
   rule's form and the form it is confused with, each used correctly. Never a wrong
   sentence, because games reuse them.
4. Families: one exercise per family, at least 6 families per rule, each family one
   evidence type, each with its own sentence and situation (reworded variants are not
   independent, spec §4.3). Per rule at least 2 typed recalls (`word_factory`) and at
   least 3 choice comprehensions; at least one rule per unit has an `archive` item.
5. Typed items: one gap `___` of 1-3 words in the prompt, with the base word in
   brackets, e.g. `(take)`, or a first-letter cue; no sentence rewrites; the gap never
   includes punctuation. `acceptedAnswers` lists every correct form: full and
   contracted (`do not`, `don't`) and British and American spellings, the British
   full form first. The 1-3 word limit counts `acceptedAnswers[0]`.
6. Choice items: exactly 4 options, all different, each standing on its own after
   shuffling: no letters, no "all/none/both of the above". Gap-fill items (`cafe`) put
   `___` in the prompt. Error-spotting items quote the exact wrong word or phrase of the
   sentence as options; "choose the correct sentence" items give four full sentences.
   `archive` items put the gap `___` inside `passage`, the prompt asks which option
   completes it, and `evidence` is one continuous span from the start of whichever of
   the clue sentence and the gap sentence comes first to the end of the one that comes
   last (`end` exclusive).
7. Every item has exactly one correct answer under the rule's scope; distractors are
   plausible errors a Hebrew-speaking learner makes, never nonsense, and only the
   targeted point decides the answer. Vocabulary stays at or below the level of the
   country's batches. No item depends on outside knowledge.
8. Hebrew file: a short unit `title`; per rule a `title` and a short `body` (2-4 sentences
   in plain Hebrew: when to use the form and the typical mistake, little grammar
   terminology); one Hebrew explanation per option of every choice item, saying why it
   is right or wrong in terms of the rule.
9. English file: no Hebrew characters. All ids lower-case ASCII as the format requires.

## Acceptance criteria

1. Both files exist and parse; `review_status` is `pending_cross_provider`.
2. `countryPackProblems("switzerland")` returns no problem (its repository test passes).
3. Every rule meets Decisions 3-7.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If the format from S14g-T1 rejects valid
  content, stop and report it.
- Never set `review_status` to `passed`. No network, no AI services, no copied text.
- Do not commit; the harness owns commits.
