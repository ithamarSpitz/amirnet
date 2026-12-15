---
id: S07G-T2
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b02.json
  - content/countries/switzerland/he/ch-b02.json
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

Every exercise of `ch-b02` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/04-batch-ch-b02.md`, `tasks/sprint-07b-review-fixes/02-fix-ch-b02.md` and `tasks/sprint-07c-exclusion-fixes/02-fix-ch-b02.md`.

## Decisions (do not reopen)

1. Exercises to fix (12), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b02-label-n-1`: Instructions for repairing the glass jar are an implausible distractor for a honey label.
   - `ch-b02-factory-n-1`: The passage describes past production, but the key uses the present tense and the Hebrew feedback claims the factory is still operating.
   - `ch-b02-channel-n-1`: Changing a planned train is an implausible way to watch the hotel weather forecast.
   - `ch-b02-channel-n-2-1`: Workers’ buckets are an implausible source for filling the canal, and the shared Hebrew gloss uses a singular verb with the plural subject [Hebrew word].
   - `ch-b02-channel-n-2-2`: The Hebrew gloss uses the singular [Hebrew word] with the plural subject [Hebrew word].
   - `ch-b02-channel-n-2-3`: The Hebrew gloss uses the singular [Hebrew word] with the plural subject [Hebrew word].
   - `ch-b02-investigate-v-1`: The evidence span omits the bell, so it fails to establish what the guard wanted to investigate.
   - `ch-b02-typical-adj-1`: The Hebrew explanation uses the malformed phrase [Hebrew word] for “like most days of that kind.”
   - `ch-b02-friendly-adj-1`: The Hebrew feedback for “Old and tired” and “Rude and unpleasant” uses singular predicates with unmarked plural subjects.
   - `ch-b02-provision-n-1`: The distractor that a remote mountain hut grows all its own food is implausible.
   - `ch-b02-concentrate-v-1`: The keyed phrase “keep attention on the book” is unidiomatic without a possessive, such as “keep their attention on the book.”
   - `ch-b02-channel-n-4`: The Hebrew match for the waterway sense uses the singular [Hebrew word] with the plural subject [Hebrew word].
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
