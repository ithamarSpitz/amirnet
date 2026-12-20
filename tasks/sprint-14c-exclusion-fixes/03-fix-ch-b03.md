---
id: S14C-T3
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

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/05-batch-ch-b03.md`, `tasks/sprint-07b-review-fixes/03-fix-ch-b03.md`, `tasks/sprint-07c-exclusion-fixes/03-fix-ch-b03.md` and `tasks/sprint-07g-exclusion-fixes/03-fix-ch-b03.md`.

## Decisions (do not reopen)

1. Exercises to fix (14), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b03-brand-n-2`: “The famous weight under which the company sells every chocolate bar” is an implausible distractor.
   - `ch-b03-combination-n-3`: Turning three numbered keys simultaneously is an implausible opening mechanism for an ordinary cupboard.
   - `ch-b03-abuse-n-3`: The Hebrew feedback translates “the mayor” as “[Hebrew word]” instead of “[Hebrew word]” or “[Hebrew word]”.
   - `ch-b03-ice-n-2`: The Hebrew feedback misleadingly uses uncountability and compatibility with “with” to justify the key, although all four options share those properties.
   - `ch-b03-definitely-adv-1`: “Definitively” also satisfies the initial-letter clue and can express certainty in this sentence.
   - `ch-b03-session-n-2`: “Course” is also defensible because a drawing course can consist of a single hour of guided instruction.
   - `ch-b03-grade-n-2`: “Her final position was 90%” is an implausible distractor because a position in a ranking ordinarily requires an ordinal value.
   - `ch-b03-nevertheless-adv-1`: The sole accepted answer is lowercase “nevertheless” even though it begins a new sentence and requires capitalization.
   - `ch-b03-predict-v-1`: “Presage” also begins with “pre” and can mean to foretell what will happen, but is excluded from the accepted answers.
   - `ch-b03-rent-v-3`: Making skis himself from old wood is an implausible distractor in the ski-rental scenario.
   - `ch-b03-shot-n-2-3`: “The ferry was cancelled again” presupposes an earlier cancellation, although the first crossing was full.
   - `ch-b03-principal-n-2-2`: The Hebrew teacher feedback incorrectly combines the singular subject “[Hebrew word]” with the plural predicate “[Hebrew word]”.
   - `ch-b03-rent-n-2-3`: “One payment after the winter ended” cannot constitute the regular payment requested by the question.
   - `ch-b03-appearance-n-2-3`: A scheduled band beginning its usual set is an implausible explanation for the crowd’s surprise.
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
