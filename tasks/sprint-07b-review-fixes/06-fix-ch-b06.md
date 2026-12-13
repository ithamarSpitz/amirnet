---
id: S07B-T6
stage: 1
model_class: hard_worker
timeout_minutes: 60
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

Batch `ch-b06` passes the independent Codex review: every finding below is fixed, and the
whole batch is audited for the same kinds of problems.

## Background

DEC-29 and DEC-30: Claude wrote and reviewed this batch; the required cross-provider
review (Codex, 2026-12-13) returned FAIL. Codex lists at most five findings per batch,
so more of the same kind may exist. The batch must still follow its original brief,
`tasks/sprint-05-content-switzerland/08-batch-ch-b06.md` (its Decisions 2–7: senses, ids, exercise
counts, templates, Hebrew explanations). The Switzerland story file refers to exercise
ids of this batch.

## Decisions (do not reopen)

1. Codex findings to fix:
   - content/countries/switzerland/batches/ch-b06.json:3477: All three suitcase exercise IDs omit the first sense ID required by the brief
   - content/countries/switzerland/batches/ch-b06.json:260: “Bound” teaches only certainty and omits the common destination sense in “bound for Zurich”
   - ch-b06-correlation-n-3: The Hebrew feedback defines correlation as two variables rising together, which excludes negative correlation
   - ch-b06-denote-v-2: The distractor “depends” makes “depends a mountain peak” ungrammatical, violating the brief’s rule for meaning items
   - ch-b06-marker-n-3: The evidence span omits the sentence identifying the markers as stripes painted on rocks, the detail required by the keyed answer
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

5. The first Codex finding (suitcase ids `ch-b06-m1-1`, `ch-b06-m2-1` and `ch-b06-m3-1` omit a
   sense id) is waived: the story file refers to these ids and Decision 4 forbids renaming
   them. Ids are opaque keys; leave the three exercises and their ids unchanged, and say so
   in the report. The waiver is recorded in `docs/brief-checks.md` for the re-review.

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
