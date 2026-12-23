---
id: S19-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b03.json
  - content/countries/switzerland/he/ch-b03.json
  - content/countries/switzerland/batches/ch-b05.json
  - content/countries/switzerland/he/ch-b05.json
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

The last five Switzerland vocabulary exercises still hidden from the learner are fixed, so a
re-review can return them. Switzerland is the learner's current country.

## Background

DEC-32: an exercise listed in a batch's `excluded_by_review` is hidden from learners. S14C fixed
85 of the 90 items the 2026-12-20 Codex re-sweep held back; a fresh-session fix check
(2026-12-21) found these five still faulty. Earlier briefs for the same batches:
`tasks/sprint-14c-exclusion-fixes/03-fix-ch-b03.md`, `05-fix-ch-b05.md`, `06-fix-ch-b06.md`.

## Decisions (do not reopen)

1. Exercises to fix (5), with the finding that still holds each back:
   - `ch-b03-definitely-adv-1`: The clue "starts with definite" still fits "definitively", and nothing else in the prompt (such as a letter count) rules it out, so the previous finding is not resolved.
   - `ch-b05-lock-n-1`: The previous finding is still not fixed. There is still no length clue, so "lockset" (and arguably "latch") fit the sentence and the definition, but only "lock" is accepted.
   - `ch-b06-impact-n-2`: The stem never mentions a tunnel or a village, so "the tunnel's" has no referent and the Hebrew claim that the sentence describes changes the tunnel caused is unsupported. "planned purpose" (bringing visitors) is also arguably defensible.
   - `ch-b06-regime-n-2`: The definition is misleading because its restrictive clause ("that enforces strict border controls") suggests "regime" only means a government that controls borders.
   - `ch-b06-developmental-adj-3`: The distractor "They skip the crawling stage entirely" makes no sense, because "they" refers to the stages, and stages cannot skip a stage.
   For the two typed items, the fix is a sentence or cue that only the keyed word fits (a
   letter count in the cue is allowed), never an extra accepted answer of another word.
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
