---
id: S07C-T7
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/simulations/bank-v1.json
  - content/simulations/he/bank-v1.json
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every section of `bank-v1` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty section;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the bank is live. The original brief still applies:
`tasks/sprint-07-simulations/02-sim-bank-content.md` and `tasks/sprint-07b-review-fixes/07-fix-bank-v1.md`.

## Decisions (do not reopen)

1. Sections to fix (each finding names the faulty question; fix it and audit the
   section's other questions for the same problem), 18 in all, with the finding that
   holds each back:
   - `sim-rs-l1-1` (question `sim-rs-l1-1-q3`): The first distractor removes the causal link and moves the onset of heavy rain to after the group stayed indoors.
   - `sim-sc-l2-3` (question `sim-sc-l2-3-q1`): Both “boring” and “moving” fit. Viewers could leave because they were emotionally overwhelmed.
   - `sim-rs-l2-2` (question `sim-rs-l2-2-q3`): The fourth option changes both time and modality, turning a past arrival into a future possibility.
   - `sim-sc-l3-1` (question `sim-sc-l3-1-q4`): Both “minority” and “majority” fit. “Only a majority” can express disappointment that access fell short of a higher target.
   - `sim-rs-l3-2` (question `sim-rs-l3-2-q2`): The keyed option adds comparisons between cities and rural areas that the stem does not establish.
   - `sim-sc-l1-1` (question `sim-sc-l1-1-q1`): “Made a taxi home” is an implausible distractor for describing how the speakers got home.
   - `sim-sc-l1-2` (question `sim-sc-l1-2-q1`): “Sand” and “metal” are implausible distractors because neither can result from a lake freezing.
   - `sim-sc-l1-3` (question `sim-sc-l1-3-q1`): “Look me the way” is ungrammatical because “look” cannot take those two objects.
   - `sim-rd-l1-1` (question `sim-rd-l1-1-q1`): The passage falsely describes every bee other than the queen as a worker, omitting male drones.
   - `sim-rs-l1-2` (question `sim-rs-l1-2-q1`): “She” can refer to Anna or her aunt, while the key specifies that Anna finishes work.
   - `sim-sc-l2-1` (question `sim-sc-l2-1-q1`): “Borrow our visit” is an implausible verb–object combination in this context.
   - `sim-sc-l2-2` (question `sim-sc-l2-2-q1`): “Ingredient” cannot introduce the scientist’s finding in the construction “The scientist’s ingredient was that…”
   - `sim-rd-l2-1` (question `sim-rd-l2-1-q1`): The passage says keepers trimmed the flame by hand, confusing the flame with the wick that needed trimming.
   - `sim-rs-l2-1` (question `sim-rs-l2-1-q1`): The key says the council is actively deciding, while the stem establishes only that it has yet to decide.
   - `sim-sc-l3-2` (question `sim-sc-l3-2-q1`): “Intense evidence” is an implausible description of the evidentiary finding that prompted further investigation.
   - `sim-sc-l3-3` (question `sim-sc-l3-3-q1`): The stem and Hebrew feedback imply that the new data proved the theory, although the sentence says only that the data supported it.
   - `sim-rd-l3-1` (question `sim-rd-l3-1-q1`): The distractor claiming white roofs were invented to protect elderly residents from illness gives an implausible origin for a measure the passage presents as a way to reflect sunlight.
   - `sim-rs-l3-1` (question `sim-rs-l3-1-q1`): The Hebrew explanation says the proposal lacked objectives entirely, while the stem says it lacked clear objectives.
2. How to fix:
   - A typed prompt where another word also fits: change the sentence or the clue so
     only the keyed word fits. Add an accepted answer only when it is a correct
     inflection of the same lemma that fits the sentence.
   - A choice item with two defensible options, or none: rewrite the stem, passage or
     options so exactly one option is right and the evidence span proves it.
   - An implausible or ungrammatical distractor: replace it with a plausible,
     grammatical, clearly wrong option of the same kind.
   - A wrong or misleading Hebrew gloss, explanation or translation: correct it to
     match the English exactly.
   - An evidence span that does not prove the key: extend or move it so it does.
3. Fix each listed section in place. Never delete or rename an id, and do not change sections
   that are not listed (they are live and reviewed).
4. Leave `review_status` and `excluded_by_review` exactly as they are; a re-review
   removes fixed sections from the list.

5. Codex review of the previous attempt (2026-12-14, FAIL). Fix every point; it supersedes
   nothing above, it only lists what is still wrong:

   1. [content/simulations/bank-v1.json:92] (content/simulations/bank-v1.json:92): `missed` creates another defensible completion for “We were tired, so we ____ a taxi home.” Someone can miss a taxi home, so the item no longer has exactly one clearly correct answer.

   2. [content/simulations/bank-v1.json:200] (content/simulations/bank-v1.json:200): Replacing `look` with `give` does not satisfy the required fix. “Give me the way to the station” remains unidiomatic and implausible rather than a plausible, grammatical, clearly wrong distractor.

   3. [content/simulations/bank-v1.json:401] (content/simulations/bank-v1.json:401): “Shorten our visit until the following week” is semantically malformed. This replaces one implausible verb-object combination with another and therefore leaves `sim-sc-l2-1` unfixed.

   4. [content/simulations/bank-v1.json:452] (content/simulations/bank-v1.json:452): “The scientist’s schedule was that the river had become much cleaner” is no more plausible than the rejected `ingredient` wording. The required plausible, grammatical distractor was not supplied.

   5. [content/simulations/bank-v1.json:761] (content/simulations/bank-v1.json:761), [content/simulations/he/bank-v1.json:54] (content/simulations/he/bank-v1.json:54): `persuasive` is defensible: persuasive evidence can prompt a committee to request further investigation. The Hebrew explanation compounds the ambiguity by asserting without support that persuasive evidence would have prevented further investigation.

## Acceptance criteria

1. Every listed section is fixed; the report lists any that could not be, with the reason.
2. No unlisted section changes (`git diff` touches only listed ids).
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
