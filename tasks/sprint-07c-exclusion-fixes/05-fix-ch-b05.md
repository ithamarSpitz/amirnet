---
id: S07C-T5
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

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/07-batch-ch-b05.md` and `tasks/sprint-07b-review-fixes/05-fix-ch-b05.md`.

## Decisions (do not reopen)

1. Exercises to fix (29), with the finding that holds each back:
   - `ch-b05-celebrate-v-1`: Both “celebrate” and “celebrated” fit because “every year” allows a present or past habit
   - `ch-b05-expectation-n-1`: Both “expectation” and “expectations” fit and are accepted, violating the one-natural-answer rule
   - `ch-b05-sexual-adj-2`: The evidence describes pollen reaching the female part of a flower but never explains the joining of cells asserted by the keyed answer
   - `ch-b05-tea-n-2`: Shoes, a map, and a ticket are implausible distractors for something to which a person adds milk and sugar
   - `ch-b05-empty-adj-1`: The clue gives the occupancy of one carriage and draws a conclusion about the entire train.
   - `ch-b05-empty-adj-2`: Table size and waiter friendliness are implausible clues to café occupancy.
   - `ch-b05-commission-n-2-1`: The clue defines commission as extra pay, although commission can be the seller’s entire compensation.
   - `ch-b05-commission-n-2-2`: The key assumes a constant commission per ticket, and walking faster is an implausible distractor.
   - `ch-b05-unique-adj-2`: The keyed sentence establishes uniqueness within one country, while the Hebrew feedback claims unrestricted uniqueness.
   - `ch-b05-association-n-1`: “Alliance” also fits the sentence and the clue for an organized group with a shared interest.
   - `ch-b05-instrument-n-2`: A mountain path and a person who gives advice are implausible options for something mounted on a wall that displays a height.
   - `ch-b05-instrument-n-2-3`: A foreign language and a winter sport are implausible categories for a piano or flute.
   - `ch-b05-practical-adj-1`: “Practicable” also fits the sentence and can describe advice that can be put into practice.
   - `ch-b05-practical-adj-2`: Remembering that mountains are beautiful and reading a long poem are implausible distractors for practical hiking advice.
   - `ch-b05-tea-n-1`: “Tisane” also fits the initial-letter clue and can be a hot drink made from dried leaves.
   - `ch-b05-soft-adj-1`: “Squishy” also fits the initial-letter clue and naturally describes a soft pillow.
   - `ch-b05-lock-n-2`: An umbrella and a map are implausible options for opening a lock.
   - `ch-b05-lock-v-1`: The clue defines locking as closing, although a door can already be closed when it is locked.
   - `ch-b05-lock-v-2`: The key and Hebrew feedback assume the guide closed the door and that reopening it requires a key, neither of which follows from “locked.”
   - `ch-b05-fuel-n-1`: The English clue says fuel makes a fire “work,” and the Hebrew gloss likewise describes fuel as operating a fire.
   - `ch-b05-fuel-n-2`: The Hebrew gloss misleadingly describes fuel as operating a fire.
   - `ch-b05-employment-n-2`: The hotel’s paint, view, and distance from the station are implausible distractors for a question about employment.
   - `ch-b05-breath-n-1`: The Hebrew gloss uses the plural verb form “[Hebrew word]” with the singular noun “[Hebrew word].”
   - `ch-b05-breath-n-2`: The evidence span omits the sentence establishing that the path was steep, and the Hebrew gloss has a singular–plural agreement error.
   - `ch-b05-increasingly-adv-1`: “Incrementally” also fits the initial-letter clue and can describe popularity growing in stages each summer.
   - `ch-b05-commission-n-2-3`: The Hebrew gloss for fuel misleadingly describes it as operating a fire.
   - `ch-b05-row-v-3`: The English clue for “lock” confuses closing a door with securing it, and the Hebrew gloss for “breath” has a singular–plural agreement error.
   - `ch-b05-sexual-adj-1`: The clue “made when” describes a product of cell fusion and misdefines the adjective as used in “sexual reproduction.”
   - `ch-b05-sexual-adj-3`: The stem conflates fertilization with sexual reproduction and skips the development from fertilized ovule to seed. All three distractors are implausible.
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
