---
id: S07G-T3
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b03.json
  - content/countries/switzerland/he/ch-b03.json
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

Every exercise of `ch-b03` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/05-batch-ch-b03.md`, `tasks/sprint-07b-review-fixes/03-fix-ch-b03.md` and `tasks/sprint-07c-exclusion-fixes/03-fix-ch-b03.md`.

## Decisions (do not reopen)

1. Exercises to fix (28), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b03-consist-v-2`: All three distractors switch from the train to unrelated subjects, so none is a plausible restatement of the note.
   - `ch-b03-brand-n-2`: “Flavour name” is also defensible because the sentence never establishes whether Alpine Star is a brand or a named flavour.
   - `ch-b03-moral-adj-2`: Walking much faster uphill is an implausible distractor in a question about moral choices.
   - `ch-b03-moral-adj-3`: Wanting to keep the purse is an implausible reason for handing it in, and the Hebrew feedback confuses nobody seeing her with her knowing that nobody saw her.
   - `ch-b03-combination-n-1`: The accepted answers omit “combo,” which fits both the sentence and the noun clue.
   - `ch-b03-combination-n-2`: The no-furniture distractor is implausible because the prompt explicitly describes the room's furniture.
   - `ch-b03-combination-n-3`: Calling the watchmaker is an implausible answer to how the lock is opened because the call itself cannot open it.
   - `ch-b03-ice-n-2`: Dust is an implausible distractor for the slippery layer left by freezing rain.
   - `ch-b03-principal-adj-3`: The Hebrew feedback treats one of the other squares as the quietest, although the passage describes both as quiet without ranking them.
   - `ch-b03-master-n-2`: “A clockmaker who only sells clocks” is an implausible distractor because its ordinary reading describes a retailer.
   - `ch-b03-definitely-adv-3`: The Hebrew feedback claims Lena rules out an early departure, although her statement establishes only her certainty about the scheduled time.
   - `ch-b03-session-n-2`: “Drawing collection” and “drawing membership” are implausible completions for a weekly meeting that visitors book individually.
   - `ch-b03-session-n-3`: “Nobody” is implausible when the museum explicitly offers the afternoon session to children.
   - `ch-b03-grade-n-2`: “Time” is an implausible completion for a result expressed as a percentage of correctly answered questions.
   - `ch-b03-grade-n-3`: The evidence establishes that Tom led his class in geography but gives no results from other subjects to establish his personal best.
   - `ch-b03-nevertheless-adv-2`: “For example” is an implausible connector because buying the ticket does not illustrate that it was expensive.
   - `ch-b03-nevertheless-adv-3`: The Hebrew feedback treats leaving at six as proof that the hikers had not waited for rain to stop, although the passage gives no earlier rain timeline.
   - `ch-b03-previously-adv-2`: “The café is nearly a school” is an implausible standalone distractor because the sentence provides no context for how it is almost a school.
   - `ch-b03-protection-n-2`: “Identification” and “communication” are implausible distractors for what a thick hat provides against the cold.
   - `ch-b03-protection-n-3`: A clear path and food and drink are implausible things for the roadside wall to provide in this passage.
   - `ch-b03-rent-v-2`: The Hebrew feedback changes reserving a boat into reserving a place and implies that no payment for use was made, although the option only rules out payment at booking.
   - `ch-b03-shot-n-3`: The Hebrew feedback treats Nina's already having a camera as evidence that she did not buy one at six.
   - `ch-b03-shot-n-2-2`: Asking for money back is an implausible distractor because the failed climb involves no transaction.
   - `ch-b03-shot-n-2-3`: The Hebrew feedback says the boat was not cancelled, confusing the vessel with the sailing.
   - `ch-b03-principal-n-2-3`: Repairing the hikers' vehicle is an implausible distractor in a passage where the principal offers stranded hikers shelter and no vehicle is mentioned.
   - `ch-b03-rent-n-2-2`: A tax charged to every visitor is an implausible distractor for a payment due on the first of each month.
   - `ch-b03-rent-n-2-3`: The evidence span states the rent amount but omits the sentence confirming that Lea actually paid it each month.
   - `ch-b03-appearance-n-2-2`: Describing another person's face and lending a costume are implausible interpretations of making an appearance at a festival.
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
