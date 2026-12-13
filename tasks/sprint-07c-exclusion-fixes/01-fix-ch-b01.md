---
id: S07C-T1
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

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/03-batch-ch-b01.md` and `tasks/sprint-07b-review-fixes/01-fix-ch-b01.md`.

## Decisions (do not reopen)

1. Exercises to fix (37), with the finding that holds each back:
   - `ch-b01-finger-n-2`: The prompt asks which sentence uses “finger” correctly, and “The river has five fingers” also works as a figurative description of its branches
   - `ch-b01-asset-n-3`: The evidence span identifies the journal as valuable but omits the sentence that establishes its value relative to the paintings
   - `ch-b01-necessarily-adv-3`: The Hebrew explanation says Lena assumed cheap hotels are always bad, but the passage only says she expected this hotel to be bad
   - `ch-b01-internal-adj-3`: The Hebrew explanation renders the clock’s “hands” as [Hebrew word] instead of [Hebrew word]
   - `ch-b01-asset-n-2`: The Hebrew feedback incorrectly presents “payment” as another meaning of “asset.”
   - `ch-b01-signal-n-2`: “A very steep path” is implausible as a signal the guide gave the group to stop.
   - `ch-b01-signal-n-3`: The Hebrew feedback identifies the railway guard as a security guard without support from the passage.
   - `ch-b01-finger-n-3`: “One finger too hard” is missing the action that conveys applying too much pressure.
   - `ch-b01-explore-v-2`: The Hebrew feedback for sleeping in a hotel uses an ungrammatical subject construction.
   - `ch-b01-explore-v-3`: The evidence span shows Tom deciding to explore and omits the outcome that supports the claim that he learned about the village.
   - `ch-b01-leadership-n-3`: The Hebrew feedback says everyone held the rope, while the passage only says Elena told them to hold it.
   - `ch-b01-commitment-n-2`: Being afraid of clocks is an implausible interpretation of a watchmaker showing commitment to his work.
   - `ch-b01-wake-v-1`: “Call” is also a four-letter verb that can mean waking someone at a requested time.
   - `ch-b01-wake-v-2`: “He started to sing” is an implausible interpretation of cold air waking Daniel.
   - `ch-b01-necessarily-adv-2`: The Hebrew feedback turns “may not be the best” into the stronger claim that it is sometimes inferior.
   - `ch-b01-bright-adj-1`: “Almost white as paper” is missing the first “as” in the comparison.
   - `ch-b01-bright-adj-3`: The door distractor is implausible for an object identified as a window, and the Hebrew feedback wrongly assumes a dirty window cannot transmit intense light.
   - `ch-b01-frame-n-2`: With no stated motive, both protecting the map and preparing it for sale are defensible reasons to frame it.
   - `ch-b01-slowly-adv-3`: The Hebrew feedback infers that the trip takes place outside darkness solely from the tourists enjoying the view.
   - `ch-b01-bond-n-2`: A heavy bag is an implausible thing for strangers to create between themselves by sharing a journey.
   - `ch-b01-bond-n-3`: Becoming rich is an implausible outcome of the mountain walk described.
   - `ch-b01-hole-n-2`: “The bag was new” is implausible as an answer to what was wrong with it.
   - `ch-b01-tie-v-1`: “Fix” also fits the three-letter blank and can mean fastening the boat to the post.
   - `ch-b01-tie-v-2`: “Counted it” is implausible for a single rope, and the Hebrew feedback incorrectly calls cutting the opposite of tying.
   - `ch-b01-chain-n-3`: The Hebrew feedback invents the claim that the guard did not close the gate by hand, although a chain can secure a gate after someone closes it.
   - `ch-b01-literature-n-2`: Road signs are an implausible answer to what someone reads as part of studying literature at university.
   - `ch-b01-victim-n-1`: Both “victim” and “victims” are accepted and fit the sentence because the number of recipients is unspecified.
   - `ch-b01-victim-n-2`: The Hebrew feedback rules out guards and tourists as victims, although the prompt gives no information about who was harmed.
   - `ch-b01-victim-n-3`: The evidence span mentions victims but omits the preceding sentence that identifies the flood.
   - `ch-b01-threaten-v-3`: “Move the boats” is also defensible because rising water could carry them away, and the mayor’s instruction does not rule that out.
   - `ch-b01-bright-adj-2-3`: The evidence span omits the wording that establishes the map’s complexity and how little time Mara spent studying it.
   - `ch-b01-bond-n-2-2`: Personal friendships with officials are an implausible thing for investors to buy through a municipal bond issue.
   - `ch-b01-bond-n-2-3`: A closer friendship with the mayor is an implausible return on the museum’s purchase of a government bond.
   - `ch-b01-chain-n-2-1`: The definition lists only shops and hotels despite using a café as its example, and it misleadingly makes common ownership a requirement.
   - `ch-b01-chain-n-2-2`: The Hebrew feedback presents common ownership as a requirement, although a hotel chain can include independently owned franchises.
   - `ch-b01-chain-n-2-3`: A physical metal chain linking the cafés is an implausible explanation for their shared business logo.
   - `ch-b01-explore-v-4`: “Serious effort and promise to a task” uses the unidiomatic construction “promise to a task” and conflates commitment with effort already expended.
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
