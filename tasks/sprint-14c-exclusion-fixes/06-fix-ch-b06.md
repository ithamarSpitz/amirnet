---
id: S14C-T6
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b06.json
  - content/countries/switzerland/he/ch-b06.json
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

Every exercise of `ch-b06` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/08-batch-ch-b06.md`, `tasks/sprint-07b-review-fixes/06-fix-ch-b06.md`, `tasks/sprint-07c-exclusion-fixes/06-fix-ch-b06.md` and `tasks/sprint-07g-exclusion-fixes/06-fix-ch-b06.md`.

## Decisions (do not reopen)

1. Exercises to fix (28), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b06-obtain-v-1`: “Order” also starts with “o” and fits both the ticket-buying context and the definition.
   - `ch-b06-distribution-n-2`: “Collection” can also mean accumulation of snow, making it defensible despite the Hebrew feedback treating it exclusively as an assortment.
   - `ch-b06-parameter-n-3`: The Hebrew feedback incorrectly treats avoiding a particular steep ridge as ruling out the steepest available route.
   - `ch-b06-dynamic-adj-2`: The distractor “empty” produces the ungrammatical phrase “a empty place.”
   - `ch-b06-dynamic-adj-3`: “Closed for the season” is an implausible description of an entire city such as Basel.
   - `ch-b06-impact-n-2`: The distractors equate an immediate change in visitor numbers with a tunnel’s physical entrance, construction or location, making them semantically implausible.
   - `ch-b06-domain-n-2`: “Watch repair is my schedule” and “Watch repair is my workshop” are implausible responses to a question about expertise.
   - `ch-b06-denote-v-2`: Only the keyed sentence contains the requested verb “denote,” so none of the distractors constitutes an alternative use of that verb.
   - `ch-b06-authority-n-3`: The Hebrew feedback calls the third option a reversal, although it substitutes hikers for the official body, and “suggested route” is an implausible meaning of “authority.”
   - `ch-b06-graph-n-2`: Monthly rainfall can also be plotted as a line on a map using an isohyet, and the Hebrew feedback assumes a time axis that the stem never specifies.
   - `ch-b06-induce-v-3`: “Better night vision” is an implausible physiological consequence of climbing too quickly.
   - `ch-b06-interval-n-3`: The Hebrew feedback uses the last downhill train to explain departures from the valley station, conflating different services.
   - `ch-b06-discourse-n-2`: “The public route about the new road” is not an idiomatic English construction.
   - `ch-b06-discourse-n-3`: The Hebrew feedback incorrectly treats everyone being permitted to speak as proof that someone actually spoke.
   - `ch-b06-stimulus-n-2`: The distractor “ornament” produces the ungrammatical phrase “a ornament.”
   - `ch-b06-algorithm-n-2`: “Alphabet” is an implausible designation for a fixed sequence of route-comparison calculations.
   - `ch-b06-fluid-n-2`: “Mechanism” and “surface” are implausible alternatives when classifying a substance by its physical state.
   - `ch-b06-fluid-n-3`: The Hebrew feedback claims the passage establishes that door closure is independent of brake fluid, although doors are never discussed.
   - `ch-b06-transformation-n-3`: The passage describes the mill’s disappearance without identifying what it became, and a glass hotel roof is an implausible surviving component of the textile mill.
   - `ch-b06-simulation-n-2`: An interactive computer tutorial can also recalculate and display avalanche movement in response to trainee input, so the keyed answer is not uniquely established.
   - `ch-b06-regime-n-2`: “These strict border controls” has no established referent in the standalone sentence.
   - `ch-b06-regime-n-3`: The town being a tourist attraction is an implausible explanation for having to present border documents three times.
   - `ch-b06-empirical-adj-2`: “Imaginary evidence” is an implausible thing for a doctor seeking careful measurements to request.
   - `ch-b06-diagnosis-n-2`: The opening participial phrase dangles, grammatically making the diagnosis itself the examiner of the traveller’s ankle.
   - `ch-b06-identification-n-3`: A photograph of the hotel is an implausible document to present as proof of personal identity.
   - `ch-b06-correlate-v-2`: Measuring tourist numbers in the same units as snow depth is a dimensionally nonsensical distractor.
   - `ch-b06-correlate-v-3`: The Hebrew feedback “[Hebrew word]” uses masculine agreement for the feminine plural noun “[Hebrew word].”
   - `ch-b06-developmental-adj-3`: The Hebrew feedback “[Hebrew word], [Hebrew word]” is garbled and fails to explain coherently why the stages cannot end before sitting begins.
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

5. Codex review of the previous attempt (2026-12-14, FAIL). Fix every point; it supersedes
   nothing above, it only lists what is still wrong:

   1. Only 71 of the 73 required exercise IDs changed. `ch-b06-authority-n-1` still teaches only an official body, not “power or right to act” ([exercise] (content/countries/switzerland/batches/ch-b06.json:1749), [sense] (content/countries/switzerland/batches/ch-b06.json:804)). `ch-b06-identification-n-1` still teaches only identity documents, not the process of recognizing or determining something ([exercise] (content/countries/switzerland/batches/ch-b06.json:3467), [sense] (content/countries/switzerland/batches/ch-b06.json:936)). This directly misses acceptance criterion 1.

   2. Two revised choice items now have multiple defensible answers. In `ch-b06-obtain-v-2`, both “obtain” and “renew” a hiking permit can require filling in a form ([line 1084] (content/countries/switzerland/batches/ch-b06.json:1084)). In `ch-b06-publish-v-2`, a company can either “prepare” or “publish” letters as a book ([line 1630] (content/countries/switzerland/batches/ch-b06.json:1630)). This violates the requirement for exactly one correct option.

   3. `ch-b06-developmental-adj-2` retains the specifically rejected distractor “departmental”; “departmental stages of childhood growth” remains implausible despite the stem rewrite ([line 3738] (content/countries/switzerland/batches/ch-b06.json:3738)). Thus the listed finding was only partially addressed.

   4. `ch-b06-bound-adj-2` replaced emotional distractors with “busy,” “broken,” and “brief,” but none is grammatical in the supplied construction: “is ___ to be crowded” ([line 2489] (content/countries/switzerland/batches/ch-b06.json:2489)). This still violates the explicit plausible, grammatical distractor rule.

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
