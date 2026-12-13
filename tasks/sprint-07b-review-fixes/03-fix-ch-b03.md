---
id: S07B-T3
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

Batch `ch-b03` passes the independent Codex review: every finding below is fixed, and the
whole batch is audited for the same kinds of problems.

## Background

DEC-29 and DEC-30: Claude wrote and reviewed this batch; the required cross-provider
review (Codex, 2026-12-13) returned FAIL. Codex lists at most five findings per batch,
so more of the same kind may exist. The batch must still follow its original brief,
`tasks/sprint-05-content-switzerland/05-batch-ch-b03.md` (its Decisions 2–7: senses, ids, exercise
counts, templates, Hebrew explanations). The Switzerland story file refers to exercise
ids of this batch.

## Decisions (do not reopen)

1. Codex findings to fix:
   - ch-b03-consist-v-2: The Hebrew explanation falsely says “consist” always takes “of.” “Consist in” is also standard
   - ch-b03-graduate-v-2: The stem says only that the guide graduated. The keyed answer requires a degree, which the stem does not establish
   - ch-b03-brand-n-3: The proving sentence compares the watches’ quality with other watches or brands, rather than with their quality
   - content/countries/switzerland/batches/ch-b03.json:10: Decision 2 requires two senses for lemmas with two common exam meanings. Coverage omits the school-head sense of “principal,” the payment sense of “rent,” and the arrival or public-event sense of “appearance”
   - ch-b03-reasonable-adj-2: All three distractors are implausible prices for a cup of tea, breaking the brief’s plausible-distractor rule
2. How to fix:
   - A typed prompt where another word also fits: change the sentence or the clue so
     only the keyed word fits. Add an accepted answer only when it is a correct
     inflection of the same lemma that fits the sentence.
   - A choice item with two defensible options, or none: rewrite the stem, passage or
     options so exactly one option is right and the evidence span proves it.
   - A wrong or misleading Hebrew gloss or explanation: correct it to match the English
     exactly.
   - A missing common second sense: add it as the original brief requires (a `-2` sense
     id, coverage `senseIds`, a gloss, an example, and at least three exercises from
     different families). If the batch has no room under the original brief's rules,
     record why in your report instead.
   - Distractors must be plausible, single-answer and grammatical.
3. Then audit every exercise of the batch for the same classes and fix what you find.
4. Never delete or rename an existing exercise id; edit exercises in place, and only
   add new ids. Keep `review_status` `"pending_cross_provider"`; the operator flips it
   after the re-review.

## Acceptance criteria

1. Every finding in Decision 1 is fixed or, for a second sense, explained in the report.
2. `countryPackProblems("switzerland")` stays empty (it runs in `npm test`).
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
