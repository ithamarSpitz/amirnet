---
id: S07C-T4
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b04.json
  - content/countries/switzerland/he/ch-b04.json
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

Every exercise of `ch-b04` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/06-batch-ch-b04.md` and `tasks/sprint-07b-review-fixes/04-fix-ch-b04.md`.

## Decisions (do not reopen)

1. Exercises to fix (48), with the finding that holds each back:
   - `ch-b04-permit-v-2`: “Penalized” also fits the sentence and the passive-voice clue
   - `ch-b04-judgment-n-2`: “Journal” also fits the sentence and the initial-letter clue
   - `ch-b04-desk-n-1`: “Divider” also fits the sentence and the initial-letter clue
   - `ch-b04-license-n-3`: The keyed answer says the license authorizes paid work, but the prompt only establishes a license to operate a boat
   - `ch-b04-guarantee-v-3`: The batch omits the common noun sense of “guarantee” as a warranty, illustrated by the watchmaker’s card
   - `ch-b04-guarantee-v-1`: “Guess” also fits the sentence and the initial-letter clue.
   - `ch-b04-till-prep-1`: The clue incorrectly describes the older word “till” as a shortening of “until.”
   - `ch-b04-till-prep-2`: The clue incorrectly describes the older word “till” as a shortening of “until.”
   - `ch-b04-till-prep-3`: The Hebrew feedback incorrectly describes the older word “till” as a shortening of “until.”
   - `ch-b04-theme-n-1`: “Thread” can also mean a unifying idea and fits the sentence and prefix clue.
   - `ch-b04-judgment-n-3`: “Platform” and “souvenir” need determiners in this sentence, and the Hebrew feedback incorrectly builds “good” into the meaning of “judgment.”
   - `ch-b04-odd-adj-1`: “Outlandish” also fits the initial-letter and meaning clues.
   - `ch-b04-odd-adj-2`: “Offbeat” also fits the initial-letter and meaning clues.
   - `ch-b04-odd-adj-2-3`: Appearing beside a drawing and being the final page are implausible explanations for a number’s parity.
   - `ch-b04-approve-v-3`: The Hebrew feedback incorrectly asserts that losing the plan would mean it had never been approved.
   - `ch-b04-loan-n-1`: “Line,” in the banking sense of a line of credit, also fits the sentence and initial-letter clue.
   - `ch-b04-loan-n-3`: “Give it to the bank’s guests” is implausible, and “monthly parts” is unidiomatic for loan repayments.
   - `ch-b04-definition-n-2`: The plural “definitions” also fits the sentence and prefix clue.
   - `ch-b04-definition-n-3`: Walking to the nearest valley is an implausible response to a teacher’s request for a word definition.
   - `ch-b04-elect-v-3`: Receiving the old mayor’s coat is an implausible explanation for becoming mayor.
   - `ch-b04-atmosphere-n-2-3`: A mountain and the ground beneath a glacier are implausible interpretations of the Earth’s protective atmosphere.
   - `ch-b04-farmer-n-1`: “Farmhand” also fits the sentence and the clue for a person whose title starts with “far.”
   - `ch-b04-farmer-n-2`: “Farmhand” also fits the sentence and the clue for a person whose title starts with “far.”
   - `ch-b04-farmer-n-3`: The Hebrew feedback for the road-repair option assigns the repair to the traveller, while the question asks what the farmer was doing.
   - `ch-b04-comparison-n-3`: “Addition,” “exception,” and “direction” form ungrammatical phrases with the fixed “in” and “with.”
   - `ch-b04-characteristic-n-3`: A building and a small boat are implausible meanings of “characteristic” when it describes the lake’s clear green water.
   - `ch-b04-rely-v-1`: “Reckon” also fits because “reckon on” can mean “depend on.”
   - `ch-b04-rely-v-2`: “Reckons” also fits the sentence and all the spelling and tense clues.
   - `ch-b04-rely-v-3`: All three distractors use ungrammatical constructions with “rely.”
   - `ch-b04-narrow-adj-2`: “Narrowish” also fits the initial-letter clue and describes a bridge that is somewhat narrow.
   - `ch-b04-narrow-adj-3`: Full buses are an implausible reason for a driver to wait at a wider point in the road.
   - `ch-b04-succeed-v-2`: “Shine” also fits because it can mean excelling at an activity.
   - `ch-b04-succeed-v-3`: The Hebrew feedback incorrectly treats getting lost as incompatible with ultimately crossing the pass successfully.
   - `ch-b04-succeed-v-2-1`: “Supplant” also starts with “s” and means taking the old mayor’s place.
   - `ch-b04-succeed-v-2-2`: “Supplant” also starts with “s” and means taking her father’s place as head of the workshop.
   - `ch-b04-succeed-v-2-3`: Travelling with his father is an implausible interpretation of succeeding him as king.
   - `ch-b04-identity-n-3`: The Hebrew feedback presents the identity check as completed, while the passage only explicitly states that the officer wanted to perform it.
   - `ch-b04-desk-n-2`: “Davenport,” a type of writing desk, also fits the sentence and clue.
   - `ch-b04-permit-v-1`: “Persuade” and “pressure” both fit the sentence and initial-letter clue.
   - `ch-b04-permit-v-3`: The key limits the ban to using cameras, while the sign can prohibit bringing them in at all.
   - `ch-b04-permit-n-2-2`: “Parking permission” also fits if the official authorization is written and can be shown.
   - `ch-b04-permit-n-2-3`: The evidence span leaves out the antecedent of “there,” which establishes that the permit covers camping near the glacier.
   - `ch-b04-seriously-adv-1`: “Soberly” also fits the sentence and initial-letter clue.
   - `ch-b04-seriously-adv-3`: The key adds carefulness, which speaking seriously does not imply.
   - `ch-b04-wild-adj-1`: “Wild-growing” also fits the prefix and meaning clues.
   - `ch-b04-wild-adj-2`: “Wild-growing” also fits the initial-letter and meaning clues.
   - `ch-b04-wild-adj-3`: The key says the goats ran, although the evidence only says they moved away quickly.
   - `ch-b04-odd-adj-4`: “In a way that is not joking” incorrectly makes the manner the subject of “joking.”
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

5. Codex review of the previous attempt (2026-12-14, FAIL). Fix every point; it supersedes
   nothing above, it only lists what is still wrong:

   1. [`ch-b04.json:392`] (content/countries/switzerland/batches/ch-b04.json:392) adds `guarantee-n-2`, but [`ch-b04-guarantee-v-3`] (content/countries/switzerland/batches/ch-b04.json:599) is its only exercise family. After all 48 findings are hypothetically removed, [`applyReviewExclusions`] (src/content/countryPack.ts:32) still hides this sense because it has fewer than three families, and consequently hides `ch-b04-guarantee-v-3`. Therefore that held-back exercise cannot return to learners, violating the goal and acceptance criterion 1. The passing tests validate filtered-pack consistency but do not assert that fixed IDs become visible after re-review.
   For this one: make `ch-b04-guarantee-v-3` reachable. Either give the new `guarantee-n-2` sense
   at least three exercise families with one recall and one comprehension exercise (new ids
   are allowed), or, if the exercise fits the existing verb sense, attach it there and drop the
   new sense. Check with `applyReviewExclusions` on a copy with the exclusion list emptied.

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
