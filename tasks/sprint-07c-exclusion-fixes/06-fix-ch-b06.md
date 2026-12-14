---
id: S07C-T6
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

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/08-batch-ch-b06.md` and `tasks/sprint-07b-review-fixes/06-fix-ch-b06.md`.

## Decisions (do not reopen)

1. Exercises to fix (73), with the finding that holds each back:
   - `ch-b06-induce-v-2`: “Insist headaches” is ungrammatical because “insist” requires “on” before a noun phrase
   - `ch-b06-correlate-v-2`: “Contradicts with the depth of snow” is ungrammatical because “contradict” takes a direct object
   - `ch-b06-simulation-n-3`: The evidence span omits the sentence that establishes the avalanche was simulated, which the keyed answer requires
   - `ch-b06-authority-n-1`: The batch omits the common sense “power or right to act,” as in “authority to close the road”
   - `ch-b06-identification-n-1`: The batch omits the common sense “the process of recognizing or determining what something is,” as in “identification of risk factors”
   - `ch-b06-repertoire-n-2`: “Ticket” is implausible as the name for the pieces an accordionist can play.
   - `ch-b06-repertoire-n-3`: The Hebrew renders “rowdy” as “cheerful,” losing the sense of noisy, unruly singing.
   - `ch-b06-obtain-v-2`: “Praise a hiking permit” is an implausible reason to fill out the form.
   - `ch-b06-distribution-n-2`: “Decision of snow” is nonsensical in a sentence about snow cover.
   - `ch-b06-distribution-n-3`: The key assumes the map covers the whole country, but the passage only describes an east–west difference.
   - `ch-b06-parameter-n-2`: “Passengers” and “pastures” are both implausible as attributes of a watch.
   - `ch-b06-parameter-n-3`: The prompt assumes Anna chose a path, but the passage ends with her checking the map and identifying no choice she made.
   - `ch-b06-aspect-n-2`: “Argument of travel” is an implausible completion for a sentence describing the role of weather.
   - `ch-b06-dynamic-adj-3`: The Hebrew calls the cafés new, while the passage describes them as busy and only calls the galleries new.
   - `ch-b06-impact-n-2`: “Island” and “instrument” are implausible in “had a huge ___ on the village.”
   - `ch-b06-impact-n-3`: The evidence shows that farmers could sell cheese in the city within hours, but leaves the keyed claim that trade grew unestablished.
   - `ch-b06-domain-n-2`: “Dealer” makes the activity of repairing watches the person who sells something.
   - `ch-b06-domain-n-3`: Owning the whole village is an implausible interpretation of “Time is my domain.”
   - `ch-b06-publish-v-2`: “Pretend the traveller’s letters as a book” is ungrammatical, and the Hebrew gloss of “polish” omits its relevant meaning of refining a text.
   - `ch-b06-denote-v-1`: “Designate” also fits the map context, the definition and the starting-letter clue.
   - `ch-b06-denote-v-2`: A triangle on a trail map cannot plausibly “defeat” or “deserve” a mountain peak.
   - `ch-b06-authority-n-2`: “Average” cannot plausibly name a park body that grants camping permission.
   - `ch-b06-authority-n-3`: The evidence identifies who signed the closure notice and leaves who ordered the closure unestablished.
   - `ch-b06-graph-n-1`: “Graphic” also fits a visual display of temperatures by month and meets the starting-letter clue.
   - `ch-b06-graph-n-2`: “Glacier” and “garden” are implausible places for the line that plots monthly rainfall.
   - `ch-b06-graph-n-3`: The Hebrew claims July is absent from the graph, although the passage only leaves July unmentioned.
   - `ch-b06-correlation-n-1`: “Connection” also expresses the stated link between elevation and snowfall and meets the starting-letter clue.
   - `ch-b06-correlation-n-2`: A “collision” between warm evenings and crowded cafés is implausible.
   - `ch-b06-induce-v-1`: “Initiate” also means to cause something to start and fits the sentence and starting-letter clue.
   - `ch-b06-induce-v-3`: “Cold and snow” are implausible effects of a climber’s ascent, and the Hebrew turns a possible effect into an unqualified claim.
   - `ch-b06-interval-n-2`: “At regular insects of thirty minutes” is nonsensical as a departure schedule.
   - `ch-b06-interval-n-3`: The Hebrew specifies six in the evening, but the passage gives no AM or PM.
   - `ch-b06-discourse-n-2`: A “discount about the new road” cannot plausibly be described as calm and respectful.
   - `ch-b06-discourse-n-3`: The Hebrew says everyone spoke, but the passage only says everyone was allowed to speak.
   - `ch-b06-stimulus-n-2`: A church bell acting as a “souvenir” does not plausibly explain why the pigeons flew up.
   - `ch-b06-algorithm-n-2`: An “ambulance” is an implausible mechanism for a booking app to calculate the cheapest route.
   - `ch-b06-fluid-n-2`: Adding a “fence” or “feather” to train brakes is implausible, and the Hebrew fabric feedback contains a malformed verb phrase.
   - `ch-b06-fluid-n-3`: Passengers drinking the brake fluid is implausible as a reason for the mechanic to check it.
   - `ch-b06-bound-adj-2`: “Eager,” “pleased” and “ashamed” all attribute emotions to a path, and the Hebrew gloss of “ashamed” gives “embarrassed.”
   - `ch-b06-bound-adj-3`: The Hebrew says there is no hope of the road opening, which goes beyond what the driver says.
   - `ch-b06-bound-adj-2-2`: A ferry being “grateful” or “sorry” for a town is implausible in a sentence announcing its destination.
   - `ch-b06-transformation-n-1`: “Transfiguration” also means a change in form or appearance and fits both the sentence and the prefix.
   - `ch-b06-transformation-n-2`: “Transaction of the town into a festival site” is an implausible completion.
   - `ch-b06-transformation-n-3`: The passage says the traveller found the same mill building and then claims that only its chimney remained.
   - `ch-b06-spatial-adj-1`: The accepted answers omit “spacial,” a valid spelling variant that also meets the clue.
   - `ch-b06-spatial-adj-2`: “Seasonal awareness” is implausible as the skill used to visualize terrain, and the Hebrew gloss gives the noun sense of “spiral” in an adjective slot.
   - `ch-b06-spatial-adj-3`: The evidence names Marta’s map-reading experience but omits the spatial nature of the puzzle needed to support the key’s more specific inference.
   - `ch-b06-translation-n-2`: An English “transaction” beneath each German dish name is an implausible menu feature.
   - `ch-b06-simulation-n-1`: “Sim” is a valid short form of “simulation” and fits “ran a computer ___ of the flood.”
   - `ch-b06-simulation-n-2`: A computer “sensation” showing the motion of an avalanche is an implausible completion.
   - `ch-b06-regime-n-2`: “Strict recipe” and “strict recess” are implausible names for a government’s border controls.
   - `ch-b06-regime-n-3`: A modern café being closed is an implausible explanation for repeated document checks at the historical border.
   - `ch-b06-marker-n-2`: A yellow “market” painted on rocks is an implausible trail sign.
   - `ch-b06-empirical-adj-2`: “Enormous evidence” is an unidiomatic way to describe a large amount of evidence, and the Hebrew incorrectly claims that evidence cannot be described as elegant.
   - `ch-b06-robot-n-2`: A rooster handing out maps is implausible, and the stem gives no automation clue to distinguish a robot from a human greeter.
   - `ch-b06-equilibrium-n-1`: “Equipoise” also means a state of balance and fits the sentence and starting-letter clue.
   - `ch-b06-equilibrium-n-2`: A boat “regaining its expedition” is an implausible description of it floating level again.
   - `ch-b06-equilibrium-n-3`: The Hebrew asserts that the captain stayed at the wheel and that the wind did not strengthen, neither of which the passage establishes.
   - `ch-b06-intensity-n-1`: “The intensity is much stronger” is unidiomatic. Intensity is higher or greater, while sunlight can be stronger.
   - `ch-b06-intensity-n-2`: “The interview of the storm” and “the invention of the storm” are implausible descriptions of a storm strengthening.
   - `ch-b06-diagnosis-n-1`: “Decision” also fits the clue and yields a grammatical sentence when “her” refers to the doctor.
   - `ch-b06-diagnosis-n-2`: “Made a quick discussion” is unidiomatic English.
   - `ch-b06-diagnosis-n-3`: The Hebrew feedback uses the feminine demonstrative “[Hebrew word]” with the masculine nouns for “fracture” and “sprain,” producing malformed standalone explanations.
   - `ch-b06-identification-n-2`: “Imagination” is implausible as the document requested by the hotel clerk.
   - `ch-b06-partial-adj-2`: “The fog gave us only a popular view” is an implausible description of limited visibility.
   - `ch-b06-partial-adj-3`: The Hebrew feedback limits the surviving image to half the tower and leaves out the roofs shown in the keyed answer.
   - `ch-b06-correlate-v-1`: “Covary” also means to vary together and fits the sentence and starting-letter clue.
   - `ch-b06-correlate-v-3`: The passage says sunny weather “rises” in July, where it needs a measurable quantity such as hours of sunshine.
   - `ch-b06-developmental-adj-1`: “Development” also fits in the standard phrase “development stage” and meets the starting-letter clue.
   - `ch-b06-developmental-adj-2`: “Departmental stages of children” is implausible, and “decisive” can reasonably describe the formative stages in the stem.
   - `ch-b06-developmental-adj-3`: “Only girls pass through them” is implausible for ordinary milestones such as sitting, crawling and walking.
   - `ch-b06-statistical-adj-1`: “Summary” also fits because averages and percentages are summary data and the word meets the starting-letter clue.
   - `ch-b06-statistical-adj-2`: “Spiritual records” is an implausible description of visitor counts and percentages.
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
