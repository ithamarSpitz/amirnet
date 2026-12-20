---
id: S14C-T1
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b01.json
  - content/countries/switzerland/he/ch-b01.json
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

Every exercise of `ch-b01` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/03-batch-ch-b01.md`, `tasks/sprint-07b-review-fixes/01-fix-ch-b01.md`, `tasks/sprint-07c-exclusion-fixes/01-fix-ch-b01.md` and `tasks/sprint-07g-exclusion-fixes/01-fix-ch-b01.md`.

## Decisions (do not reopen)

1. Exercises to fix (17), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b01-asset-n-3`: “A new railway” is an implausible distractor for a small museum’s most valuable possession.
   - `ch-b01-finger-n-1`: “Forefinger” also satisfies the definition, pointing example and initial-letter clue but is not accepted.
   - `ch-b01-finger-n-2`: The knee and toenail distractors are implausible body parts for pointing at a mountain in this context.
   - `ch-b01-explore-v-2`: “Sold things in the market” is an implausible interpretation of exploring a valley.
   - `ch-b01-explore-v-3`: The evidence establishes that Tom explored the village but does not establish that he walked, as the key specifies.
   - `ch-b01-leadership-n-2`: “Buying tickets” is an implausible meaning of leadership when guiding a group across a mountain pass.
   - `ch-b01-leadership-n-3`: Describing the snowfall afterward is an implausible reason for the village to thank Elena in this rescue scenario.
   - `ch-b01-commitment-n-2`: Wanting to sell the shop and working only on Sundays are arbitrary, implausible interpretations of professional commitment.
   - `ch-b01-hire-v-3`: Borrowing money from the owner does not plausibly explain how Luca obtained employment at the shop.
   - `ch-b01-hole-n-1`: “Be careful, there is a ___ in the path” contains a comma splice between independent clauses.
   - `ch-b01-threaten-v-2`: The fame distractor is implausible, and the Hebrew feedback misleadingly implies that a storm cannot threaten a village if it ultimately passes without damage.
   - `ch-b01-threaten-v-3`: The bare-infinitive answers do not grammatically answer the question about a danger, and none of the three distractors describes a danger.
   - `ch-b01-division-n-2`: “It warms them” is an implausible interpretation of a mountain range forming a natural division.
   - `ch-b01-secure-v-2-3`: The passage inexplicably switches from queuing at a ticket office to obtaining a hotel room, creating an incoherent transaction.
   - `ch-b01-bright-adj-2-3`: Wearing a lamp on her coat is an implausible reason for the guide to call Mara a bright student.
   - `ch-b01-bond-n-2-3`: Free admission to government museums is an implausible benefit of purchasing a government bond.
   - `ch-b01-chain-n-2-2`: “A family that visits hotels” is an implausible meaning of chain, and its Hebrew feedback confuses the selling family with the proposed buyer.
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
