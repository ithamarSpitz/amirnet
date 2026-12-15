---
id: S07G-T6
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
`tasks/sprint-05-content-switzerland/08-batch-ch-b06.md`, `tasks/sprint-07b-review-fixes/06-fix-ch-b06.md` and `tasks/sprint-07c-exclusion-fixes/06-fix-ch-b06.md`.

## Decisions (do not reopen)

1. Exercises to fix (55), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b06-repertoire-n-1`: “Range” also fits the starting-letter clue and describes the set of songs the pianist can play.
   - `ch-b06-repertoire-n-2`: “Souvenir” is implausible as a category containing waltzes, marches and songs an accordionist plays.
   - `ch-b06-obtain-v-2`: “Renew” also fits if visitors are extending the first permit they received. The Hebrew feedback assumes they have yet to receive it.
   - `ch-b06-distribution-n-1`: “Dispersion” also fits the definition, the rainfall context and the starting-letter clue.
   - `ch-b06-distribution-n-2`: “The invention of snow was uneven” is an implausible description of different amounts of snow cover.
   - `ch-b06-parameter-n-2`: “Parcels” is implausible as a collective description of a watch’s accuracy, size and strength.
   - `ch-b06-aspect-n-1`: “Attribute” also fits the definition and starting-letter clue when cost and weather are treated as features of the plan.
   - `ch-b06-aspect-n-2`: “Article of travel” is implausible as a description of the role of weather.
   - `ch-b06-dynamic-adj-3`: The Hebrew feedback for “Closed for the season” uses a malformed definite noun phrase for “the cafés.”
   - `ch-b06-impact-n-2`: “Had a huge insurance on the village” is ungrammatical, and the Hebrew feedback incorrectly treats “impression on” as invalid.
   - `ch-b06-domain-n-1`: “Duty” also fits when making cheese is understood as the village dairy’s responsibility.
   - `ch-b06-domain-n-2`: “Dozen” is implausible as a name for Herr Keller’s area of expertise.
   - `ch-b06-publish-v-1`: The unaccepted phrasal verb “put out” also means “publish” and fits the sentence and starting-letter clue.
   - `ch-b06-publish-v-2`: “Punish the letters as a book for public sale” is an implausible completion.
   - `ch-b06-denote-v-2`: A triangle symbol dividing a mountain peak is implausible in this trail-map context.
   - `ch-b06-authority-n-2`: Every distractor omits “authority,” so none can plausibly exemplify the two requested uses.
   - `ch-b06-authority-n-3`: A traveller’s personal opinion is an implausible meaning for either use of “authority” in the official notice.
   - `ch-b06-graph-n-2`: “The line on the gallery” is implausible as a way to identify where monthly rainfall is plotted.
   - `ch-b06-correlation-n-1`: “Concordance” also has eleven letters and can describe the statistical agreement between the rankings of elevation and snowfall.
   - `ch-b06-correlation-n-2`: A “ceremony between warm evenings and crowded lakeside cafés” is an implausible completion.
   - `ch-b06-induce-v-2`: “Inspect” and “inform” implausibly make ascent the agent that examines or notifies headaches.
   - `ch-b06-interval-n-2`: “At regular instruments of thirty minutes” is an implausible way to describe a departure schedule.
   - `ch-b06-discourse-n-2`: “Distance about the new road” is ungrammatical in context, and the Hebrew feedback wrongly rules out a document having a calm, respectful tone.
   - `ch-b06-stimulus-n-2`: Calling the bell a “schedule” is implausible when the sentence describes an immediate reaction to its sound.
   - `ch-b06-algorithm-n-2`: “Uses an altitude” is an implausible completion for an app finding the cheapest rail route.
   - `ch-b06-fluid-n-2`: Adding a filter to a braking system is plausible, and the stem gives no detail to distinguish a filter from a fluid.
   - `ch-b06-fluid-n-3`: Cleaning windows and cooling passenger seats are implausible reasons to check the fluid in the train’s brakes.
   - `ch-b06-bound-adj-3`: The key shifts the driver’s inference that the road is already closed into a prediction about its future state.
   - `ch-b06-bound-adj-2-2`: A ferry being “responsible for” the town is implausible in a sentence announcing its destination.
   - `ch-b06-bound-adj-2-3`: “The traveller needed Zurich” is unidiomatic for a passenger who needed to get to Zurich.
   - `ch-b06-transformation-n-2`: “The tradition of the dull grey town into a bright festival site” is an ungrammatical completion.
   - `ch-b06-spatial-adj-2`: “Seasonal awareness” is implausible as the skill used to visualize hills from map contours.
   - `ch-b06-translation-n-2`: “Transcription” could refer to an English phonetic rendering of a German dish name, while “transition” is implausible as a menu entry.
   - `ch-b06-simulation-n-2`: “A computer situation shows how an avalanche moves” is an unidiomatic completion.
   - `ch-b06-regime-n-1`: “Regency” also meets the starting-letter clue and can name a government that closed the borders.
   - `ch-b06-regime-n-2`: “Under the strict request of the old government” is unidiomatic in a sentence describing border requirements.
   - `ch-b06-regime-n-3`: The evidence establishes that permission was required to cross the border and leaves the reason for three separate checks unexplained.
   - `ch-b06-marker-n-2`: A “mirror” or “master” painted on rocks is implausible as the intended trail sign.
   - `ch-b06-empirical-adj-1`: The Hebrew gloss presents observation and experimentation as joint requirements, although observation alone can provide empirical evidence.
   - `ch-b06-empirical-adj-2`: “Elegant” is also defensible because evidence collected by careful measurement can be elegant, as the Hebrew feedback acknowledges.
   - `ch-b06-empirical-adj-3`: Flying a kite is implausible as a standalone test of whether low-flying swallows predict rain.
   - `ch-b06-robot-n-2`: The human roles “runner,” “ranger” and “referee” are implausible completions for a small metal object that greets visitors automatically.
   - `ch-b06-equilibrium-n-2`: A boat “regaining its entrance” is implausible, and the Hebrew feedback for “equipment” is incoherent.
   - `ch-b06-intensity-n-1`: “Irradiance” also starts with “i” and fits as a measure of the strength of sunlight.
   - `ch-b06-intensity-n-2`: “The intention of the storm” implausibly attributes intent to the weather.
   - `ch-b06-diagnosis-n-2`: “Made a quick direction” is unidiomatic English in this context.
   - `ch-b06-identification-n-2`: Every distractor omits “identification,” so none can plausibly exemplify the two requested uses.
   - `ch-b06-partial-adj-1`: “Patchy” also fits the starting-letter clue and can describe incomplete views through cloud.
   - `ch-b06-partial-adj-2`: “Practical view” is implausible as a description of what fog allowed the observers to see.
   - `ch-b06-partial-adj-3`: The Hebrew feedback for “The whole church” uses a malformed phrase to say that the church is only partly visible.
   - `ch-b06-correlate-v-2`: The number of tourists “cancels with the depth of snow” is nonsensical in the stated relationship.
   - `ch-b06-correlate-v-3`: The Hebrew feedback for the winter option claims sales were high in July, while the passage establishes only that they rose in July.
   - `ch-b06-developmental-adj-2`: “Decorative stages of childhood” is implausible as a description of phases of growth.
   - `ch-b06-statistical-adj-2`: “Seasonal” also fits records tracking average visitor numbers by month, and “stationary” is implausible in this context.
   - `ch-b06-m3-1`: The English and Hebrew clues for “empirical” present observation and experimentation as joint requirements, although either can supply empirical evidence.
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
