---
id: S07G-T5
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b05.json
  - content/countries/switzerland/he/ch-b05.json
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

Every exercise of `ch-b05` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/07-batch-ch-b05.md`, `tasks/sprint-07b-review-fixes/05-fix-ch-b05.md` and `tasks/sprint-07c-exclusion-fixes/05-fix-ch-b05.md`.

## Decisions (do not reopen)

1. Exercises to fix (27), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b05-empty-adj-2`: The Hebrew feedback assumes customers waiting for a table are inside, although they could be waiting outside an empty café.
   - `ch-b05-commission-n-2`: A kind of rope and a lone bridge guide are implausible interpretations of a commission described as having five members.
   - `ch-b05-unique-adj-1`: “Unparalleled” also starts with u and fits a bridge with no counterpart anywhere in the world.
   - `ch-b05-unique-adj-2`: The Hebrew feedback changes “clocks like this one” to “identical clocks” and “the cheapest” to “cheaper.”
   - `ch-b05-association-n-2`: A kind of pier is an implausible distractor for an association that collects dues and repairs the pier.
   - `ch-b05-instrument-n-1`: The Hebrew gloss implies that an instrument must be delicate, although the clue covers measuring devices generally.
   - `ch-b05-instrument-n-2`: The calendar, timetable, and photograph are implausible sources for the stated height reading, and the Hebrew gloss misleadingly implies that instruments must be delicate.
   - `ch-b05-instrument-n-2-2`: A meeting room is an implausible meaning for “instrument” in a passage about families owning objects used to play music.
   - `ch-b05-instrument-n-2-3`: A case for carrying music books is an implausible category for a piano or flute that a child learns to play.
   - `ch-b05-investor-n-2`: The highlighted evidence refers to the recipient of the money only as “it,” with the factory named outside the span.
   - `ch-b05-practical-adj-2`: Leaving drinking water behind and deliberately wearing smooth-soled shoes on wet rocks are implausible candidates for practical hiking advice.
   - `ch-b05-lovely-adj-1`: The informal British adjective “lush” also starts with l and can describe a very enjoyable evening.
   - `ch-b05-row-n-1`: “Rank” also starts with r and can mean a line of seats, so it fits the stated clue.
   - `ch-b05-youth-n-2`: The Hebrew feedback says the writer travelled by train at eighty, but the passage gives eighty as her age when she wrote the journal.
   - `ch-b05-lock-n-1`: The clue defines a lock as requiring a key, although combination locks also secure doors.
   - `ch-b05-lock-v-2`: Checking the door’s material and removing its handle are implausible interpretations of turning a key to lock it.
   - `ch-b05-fuel-n-2`: Cold winter air is an implausible candidate for stove fuel.
   - `ch-b05-expectation-n-2`: Having little money is an implausible paraphrase of expecting an unimpressive glacier.
   - `ch-b05-employment-n-2`: A tour group meeting in the lobby is an implausible example of paid hotel work.
   - `ch-b05-celebrate-v-2`: Cancelling and delaying the opening are implausible purposes for festivities held when the line has already opened.
   - `ch-b05-shoulder-n-2`: The fingertip and the area behind the ear are implausible shoulder locations.
   - `ch-b05-increasingly-adv-2`: Warmth limited to nighttime is an implausible interpretation of a change toward warmer weather.
   - `ch-b05-commission-n-3`: The Hebrew gloss describes the instrument itself as delicate, while the English pair describes the work as delicate.
   - `ch-b05-tea-n-3`: “A fastening that needs a key” misleadingly excludes keyless locks.
   - `ch-b05-sexual-adj-1`: “Syngamic” also starts with s and describes reproduction involving the fusion of male and female gametes.
   - `ch-b05-sexual-adj-2`: All three distractors describe activities unrelated to producing new plants.
   - `ch-b05-sexual-adj-3`: The Hebrew feedback misstates what develops from plant parts in vegetative reproduction by attributing that development to the process itself.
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
