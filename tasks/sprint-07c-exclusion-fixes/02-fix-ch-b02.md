---
id: S07C-T2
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
`tasks/sprint-05-content-switzerland/04-batch-ch-b02.md` and `tasks/sprint-07b-review-fixes/02-fix-ch-b02.md`.

## Decisions (do not reopen)

1. Exercises to fix (21), with the finding that holds each back:
   - `ch-b02-concentrate-v-1`: The Hebrew feedback claims the writer is holding the book, which the prompt never establishes
   - `ch-b02-friendly-adj-1`: The Hebrew feedback mistranslates “strange” as “foreign” or “unfamiliar” and wrongly calls “strange and silent” the opposite of “friendly”
   - `ch-b02-investigate-v-1`: The keyed option says the guard wanted to find out what caused the bell, when he wanted to find out why it rang
   - `ch-b02-label-n-1`: The distractors describe providing a view, shade, or power, none of which is a plausible function of a label as the brief requires
   - `ch-b02-root-n-1`: The batch omits the common second sense of “root” as an underlying cause or origin
   - `ch-b02-amaze-v-1`: The key and Hebrew feedback make admiration part of the answer, although “amazed” can express extreme surprise alone.
   - `ch-b02-device-n-1`: The Hebrew feedback describes a clock located in three cities, misreading the distractor about a device that tells the time for three cities.
   - `ch-b02-device-n-2`: The definition misleadingly limits devices to one job and uses a phone, which can serve many functions, as its example.
   - `ch-b02-forest-n-3`: The key accepts “forests,” which conflicts with the singular clue “a large area of trees.”
   - `ch-b02-factory-n-1`: The Hebrew feedback gives the workforce as exactly 200 when the passage says over 200, and the manager-only production distractor is implausible for a factory of this scale.
   - `ch-b02-expense-n-1`: The key defines an expense as money that must be spent, but the travellers avoid the hotel expense by sleeping in a hut.
   - `ch-b02-channel-n-1`: The Hebrew feedback claims that changing channels cannot change the map, even though switching channels can change the map displayed on TV.
   - `ch-b02-channel-n-3`: The key accepts “channels,” which conflicts with the singular clue “a television station.”
   - `ch-b02-channel-n-2-1`: “Rain from the lake” is an implausible direct source of water, and “Buckets carried by workers” names containers instead of their contents.
   - `ch-b02-resident-n-1`: The Hebrew feedback attributes the festival’s organization to the residents, while the passage only says they welcome visitors with it.
   - `ch-b02-provision-n-2-1`: A spoken greeting is an implausible interpretation of a rental agreement term that requires guests to close the gate.
   - `ch-b02-plenty-n-1`: “Too old to eat” describes condition rather than quantity, and “exactly one” is incompatible with the mass noun “bread” in this sentence.
   - `ch-b02-entirely-adv-1`: The Hebrew feedback conflates light snow coverage with incomplete coverage, even though a thin layer can cover the entire village.
   - `ch-b02-strongly-adv-1`: The Hebrew feedback treats the guide’s emphatic advice as a warning without any stated danger or consequence.
   - `ch-b02-bridge-n-1`: Hiding the bridge from visitors is an implausible purpose for its roof, and the Hebrew feedback invents the detail that the bridge is shown to visitors.
   - `ch-b02-amaze-v-4`: The matching definition misleadingly restricts a device to a small machine designed for a single job.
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
