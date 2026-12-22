---
id: S17-T2
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/italy/grammar/it-g02.json
  - content/countries/italy/he/it-g02.json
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

Grammar unit `it-g02` teaches conditionals (spec §4.2 stage 6, DEC-35) for Italy, with
original rules and exercises that pass every validator, and waits for the item sweep.

## Background

DEC-35/DEC-36 in `docs/decisions.md` and the grammar unit format from S14g (read
`src/content/grammar.ts` and its use in `src/content/countryPack.ts`; follow the
format exactly as implemented there). Spec §4.2: a lesson is a short explanation, two
contrasting examples, focused practice and mixed practice; explaining the rule in
words is not required if the learner applies it in new situations; a style choice is
never presented as a grammar rule. The exam's grammar section is grammar in context
(§2, `docs/spec/02-exam-profile.md`), and word forms are practised in the Word Factory
(§6). DEC-12: original items only, never NITE material. Typed answers are graded by
`normalizeAnswer` (`src/core/grading.ts:3-11`): trim, lower case, quotes and spaces
standardised, one final `.!?` removed; nothing else is forgiven, and a wrong answer
shows `acceptedAnswers[0]` as the correct one (already on for grammar). Options are shuffled on every attempt
(DEC-35 item 03). Story setting: an old journal with a cracked cover, written by a traveller who crossed Italy long ago: a harbour arrival and a coastal train, ancient towns, markets, the coast and the lakes of the north. Read the italy vocabulary batches
(`content/countries/italy/batches/*.json`) for the story's style and reuse their
words where they fit.

## Decisions (do not reopen)

1. New files `content/countries/italy/grammar/it-g02.json` and
   `content/countries/italy/he/it-g02.json`. `unitId` `"it-g02"`, `countryId`
   `"italy"`, `version` 1, `stage` 6, `review_status`
   `"pending_cross_provider"`, `excluded_by_review` `[]`.
2. Rules, in this order (rule id `it-g02-<slug>`), each with its scope; anything
   outside the scope is not tested:
   - `it-g02-first-conditional`: if / unless + present simple for a condition about the future (a real, likely situation), not will in that if clause. The Hebrew body says "usually", since will after if is correct for willingness or polite requests; such sentences are never tested. Typed items gap only the if-clause verb (base verb in brackets); the result clause is always given in full, and `acceptedAnswers` also list the present perfect or present continuous wherever it fits (the item tests will against the present, nothing else). Choice items test will against the present simple in the if clause; unless items keep the meaning of if ... not.
   - `it-g02-second-conditional`: if + past simple, would + base verb for an imagined present only: the situation says plainly that the condition is not true now (I have no car, so ...), so a first conditional cannot fit. were for every person; typed `acceptedAnswers` accept was after I/he/she/it as well, and was and were never appear in one option set. Unlikely-future items are never written.
   - `it-g02-third-conditional`: if + had + past participle, would have + past participle for an imagined past. The situation says plainly what really happened; result gaps are affirmative only (never would not have); mixed conditionals are never tested; could have / might have never appear as options.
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

## Unit-specific overrides

1. In every typed result-clause gap (second and third conditional), the base verb in brackets
   is the main verb and the situation rules out could and might (a plain, certain result),
   so would is the only modal that fits.
2. The subject is never part of a typed gap. `acceptedAnswers` list the full form first and the contracted form of the verb phrase only where it is a separate word (wouldn't for would not); 'd is never an accepted answer; would've is listed after would have wherever would have is.

## Acceptance criteria

1. Both files exist and parse; `review_status` is `pending_cross_provider`.
2. `countryPackProblems("italy")` returns no problem (its repository test passes).
3. Every rule meets Decisions 3-7.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If the grammar format rejects valid
  content, stop and report it.
- Never set `review_status` to `passed`. No network, no AI services, no copied text.
- Do not commit; the harness owns commits.

## Lessons from the S14g grammar sweep

The independent sweep of the S14g units excluded items for these faults; avoid them
from the start:

1. A typed item where another polarity, tense, modal or form is equally correct
   ("since Monday we ___ (be) able to" also takes "haven't been"). Every typed situation
   must rule out every other form; change the situation, never just the accepted answers.
2. A choice item where a second option is also correct under a looser reading. Check each
   distractor against the sentence as a native speaker would read it.
3. A Hebrew rule body that states the rule too broadly or with a wrong example (one
   body said a word "never" goes somewhere it sometimes does). State the scope exactly,
   with "usually" where the rule has exceptions.
4. A Hebrew explanation that does not match its option, or Hebrew agreement errors.
