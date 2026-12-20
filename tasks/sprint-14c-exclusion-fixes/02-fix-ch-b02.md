---
id: S14C-T2
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b02.json
  - content/countries/switzerland/he/ch-b02.json
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every exercise of `ch-b02` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/04-batch-ch-b02.md`, `tasks/sprint-07b-review-fixes/02-fix-ch-b02.md`, `tasks/sprint-07c-exclusion-fixes/02-fix-ch-b02.md` and `tasks/sprint-07g-exclusion-fixes/02-fix-ch-b02.md`.

## Decisions (do not reopen)

1. Exercises to fix (12), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b02-amaze-v-1`: The Hebrew feedback incorrectly describes boredom as the opposite of surprise.
   - `ch-b02-forest-n-1`: The nearby lake is an implausible explanation for why the forest was dark.
   - `ch-b02-forest-n-3`: “Forestland” also satisfies the prefix, definition and sentence, but only “forest” is accepted.
   - `ch-b02-label-n-1`: Directions from the village to the mountain are an implausible distractor for information on a honey jar label.
   - `ch-b02-root-n-3`: “Rootlets” also satisfies the prefix, plural requirement and water-absorption clue, but is rejected.
   - `ch-b02-channel-n-1`: Switching the map she was reading is an implausible distractor for changing channels to watch a weather forecast.
   - `ch-b02-channel-n-2-1`: The sentence incorrectly makes melting snow the subject of “carried water down to the lake” instead of the channel.
   - `ch-b02-investigate-v-1`: Looking for a window cleaner is an implausible explanation for a museum guard investigating a bell at night.
   - `ch-b02-resident-n-2`: “Resider” is also a valid noun for someone who lives in a particular place and satisfies the prefix.
   - `ch-b02-resident-n-3`: “Residers” also satisfies the prefix, plural requirement and definition, but is rejected.
   - `ch-b02-provision-n-1`: The passage shifts without justification from past tense “was far” to present tense “is done” when describing the same situation.
   - `ch-b02-concentrate-v-1`: Being unable to afford or carry the book is an implausible consequence of noise on the train.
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
   - Options are shuffled on every attempt (DEC-35 item 03): no option may name a
     letter or position, and none is "all/none/both of the above".
   - A typed prompt keeps one natural answer: besides the first letter, give a short
     English meaning cue; when British and American spellings differ, the British
     spelling comes first in `acceptedAnswers`.
   - If a finding is itself mistaken, still make the item clearer on that point, and
     say in the report what you changed and why.
3. Fix each listed exercise in place. Never delete or rename an id, and do not change exercises
   that are not listed (they are live and reviewed).
4. Leave `review_status` and `excluded_by_review` exactly as they are; a re-review
   removes fixed exercises from the list.

## Acceptance criteria

1. Every listed exercise is fixed; the report lists any that could not be, with the reason.
2. No unlisted exercise changes (`git diff` touches only listed ids).
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
