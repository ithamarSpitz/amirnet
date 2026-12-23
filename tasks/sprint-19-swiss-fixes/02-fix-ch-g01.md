---
id: S19-T2
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/grammar/ch-g01.json
  - content/countries/switzerland/he/ch-g01.json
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

Every exercise of grammar unit `ch-g01` held back by the 2026-12-22 item sweep is fixed, so a
re-review can return it. Switzerland is the learner's current country.

## Background

A grammar rule is shown only while it keeps at least 5 families, 2 choice comprehension items
and 1 typed recall after exclusions (`applyGrammarReviewExclusions`); some rules of `ch-g01` are
hidden now because of the items below. The unit's original brief still applies:
`tasks/sprint-14g-grammar/02-unit-ch-g01.md`, including its Decisions 3-9 and the review findings
section if it has one; where any of them conflicts with Decision 2 below, Decision 2 wins.

## Decisions (do not reopen)

1. Exercises to fix (5), with the finding that holds each back:
   - `ch-g01-word-order-2`: "My brother bought a ticket today in Bern" is also natural, correct English. Place-before-time is a tendency, not a rule. Fix: rewrite the sentence so the gap tests the fixed rule (nothing between the verb and its object), not the order of place and time.
   - `ch-g01-word-order-3`: Option C, "The old man sold bread on Saturday in the market.", is grammatical, so the item has two defensible answers.
   - `ch-g01-word-order-5`: Option D, "his shop at eight in Geneva", is grammatical, so the item has two defensible answers.
   - `ch-g01-word-order-6`: Option C, "bought a map at nine in the shop", is grammatical, and the evidence span doesn't decide between C and D, so the item has two defensible answers.
   - `ch-g01-adjective-adverb-2`: "The weather became calmer by the evening" is equally natural and correct, and it is still an adjective, but the typed key accepts only "calm". Fix: change the sentence so only "calm" fits (no comparison context), never accept "calmer".
2. How to fix: change the sentence, situation or options so exactly one answer is correct
   under the rule's scope (a time cue, a polarity cue, a context that rules out the other
   reading). For a typed item, add an accepted answer only when it is the same form written
   differently (contraction, spelling), never a second form the rule does not test; never
   delete an item. Word-order items about place and time: put the decision on a fixed
   rule (no phrase between verb and object), never on place-before-time, which is only a
   tendency (the rule body says "usually"). Fix any Hebrew explanation to match its option.
3. Fix each listed exercise in place. Never delete or rename an id, and do not change exercises
   that are not listed.
4. Leave `review_status` and `excluded_by_review` exactly as they are.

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
