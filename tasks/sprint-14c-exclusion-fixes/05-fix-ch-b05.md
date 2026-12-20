---
id: S14C-T5
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b05.json
  - content/countries/switzerland/he/ch-b05.json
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

Every exercise of `ch-b05` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/07-batch-ch-b05.md`, `tasks/sprint-07b-review-fixes/05-fix-ch-b05.md`, `tasks/sprint-07c-exclusion-fixes/05-fix-ch-b05.md` and `tasks/sprint-07g-exclusion-fixes/05-fix-ch-b05.md`.

## Decisions (do not reopen)

1. Exercises to fix (7), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b05-association-n-2`: The Hebrew feedback says members used the boats, whereas the passage establishes only that they were entitled to use them.
   - `ch-b05-investor-n-2`: All four options assume the investor was male, although the passage never specifies the investor's gender.
   - `ch-b05-row-v-2`: Pulling a boat along the shore is an implausible distractor for moving it across the lake.
   - `ch-b05-lock-n-1`: “Lockset” also satisfies the initial-letter clue, definition and sentence, but only “lock” is accepted.
   - `ch-b05-expectation-n-2`: The Hebrew feedback incorrectly treats taking a photograph as proof that the traveller wanted to take one.
   - `ch-b05-celebrate-v-2`: Using music, cake and fireworks to investigate a railway opening is an implausible distractor.
   - `ch-b05-breath-n-2`: The angry-sister distractor has no plausible connection to Tom's decision to sit down in the passage.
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
