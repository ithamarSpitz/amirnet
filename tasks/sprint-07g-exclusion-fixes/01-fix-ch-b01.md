---
id: S07G-T1
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b01.json
  - content/countries/switzerland/he/ch-b01.json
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

Every exercise of `ch-b01` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/03-batch-ch-b01.md`, `tasks/sprint-07b-review-fixes/01-fix-ch-b01.md` and `tasks/sprint-07c-exclusion-fixes/01-fix-ch-b01.md`.

## Decisions (do not reopen)

1. Exercises to fix (35), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b01-asset-n-2`: “A heavy tool” and “a kind of payment” are implausible interpretations of patience being an asset.
   - `ch-b01-signal-n-2`: “A loud argument” is implausible as a signal deliberately given by a guide, and the Hebrew feedback confuses the instruction to stop with the act of stopping.
   - `ch-b01-signal-n-3`: The evidence span gives the instruction to wait but omits the preceding sentence identifying the red light as the signal.
   - `ch-b01-finger-n-2`: Wearing a tiny hat on a finger is possible, so that sentence also uses “finger” correctly. Walking uphill on one finger is implausible.
   - `ch-b01-relevant-adj-2`: The Hebrew feedback says the guide requested only a subset of the papers, although all the papers could meet the relevance requirement.
   - `ch-b01-explore-v-2`: Exploring a valley does not establish that the group walked, but the key and the Hebrew feedback present walking as certain.
   - `ch-b01-leadership-n-2`: “Taking photographs” is implausible as a meaning of “leadership” in the account of a guide leading a group across a pass.
   - `ch-b01-leadership-n-3`: Selling tickets is an implausible reason for the village to thank Elena after the rescue.
   - `ch-b01-commitment-n-3`: The evidence span describes Anna’s repeated attendance and lack of pay but omits the sentence explaining that she came to teach.
   - `ch-b01-wake-v-2`: “He lost his way” is an implausible interpretation of cold air waking Daniel.
   - `ch-b01-necessarily-adv-2`: “Every mountain is equally high” is an implausible interpretation of a comparison involving the highest mountain.
   - `ch-b01-necessarily-adv-3`: The Hebrew feedback treats “Rooms should be clean” as a detail from the passage, which states only that Lena’s room was clean.
   - `ch-b01-bright-adj-2`: The key describes the lake as full of strong light, while the sentence describes how it looked when lit by the sun.
   - `ch-b01-frame-n-2`: Hiding the map is an implausible purpose for putting it in a glass frame.
   - `ch-b01-slowly-adv-3`: The Hebrew feedback incorrectly concludes that travelling slowly rules out being faster than every other train.
   - `ch-b01-bond-n-2`: A train ticket is an implausible thing for strangers to create between themselves by sharing a journey.
   - `ch-b01-bond-n-3`: The Hebrew feedback claims Hans and his grandson did not argue, although the passage only says they laughed and shared stories.
   - `ch-b01-hire-v-2`: “Visited them” is an implausible interpretation of a hotel hiring cooks.
   - `ch-b01-hire-v-3`: The Hebrew feedback claims Luca did not pay for lessons, although the passage says only that the owner hired him.
   - `ch-b01-internal-adj-2`: “Modern” is an implausible synonym for “internal.”
   - `ch-b01-chain-n-2`: A strip of cloth could tie a gate shut, but it is implausible as a device for locking it.
   - `ch-b01-chain-n-3`: The passage and question conflate physically closing the gate with securing it shut, making the guard’s hands defensible under the ordinary meaning of “closed.”
   - `ch-b01-literature-n-2`: Train timetables and weather reports are implausible as the expected reading in a university literature course.
   - `ch-b01-literature-n-3`: The Hebrew feedback mistranslates “guidebooks” as “[Hebrew word],” which reads as a guide’s books.
   - `ch-b01-victim-n-3`: The Hebrew feedback rules out teachers as flood victims, although the passage does not identify the victims by occupation.
   - `ch-b01-threaten-v-2`: Bringing tourists is an implausible interpretation of a storm threatening a village.
   - `ch-b01-threaten-v-3`: “Flow safely beneath the bridge” is also defensible because the broad question asks what might happen and the mayor’s warning leaves that outcome open.
   - `ch-b01-division-n-2`: “It names them” is implausible as an explanation of how a mountain range divides two regions.
   - `ch-b01-division-n-3`: The evidence span omits the examples that establish the division is geographic and merely refers to a division between languages.
   - `ch-b01-secure-adj-2`: Painting and newness are implausible security checks, and the key treats a lock as necessary even though a door can also be secured with a bar or bolt.
   - `ch-b01-secure-v-2-2`: “She checked the lock” is implausible for obtaining a train ticket and does not express the alternative sense of fastening or locking something.
   - `ch-b01-bright-adj-2-3`: The Hebrew feedback uses “[Hebrew word],” literally “put on a lamp” as clothing, for a lamp attached to a coat.
   - `ch-b01-bond-n-2-3`: Voting rights and ownership of part of the government are implausible benefits of holding a government bond.
   - `ch-b01-chain-n-2-2`: A route connecting towns is an implausible buyer of a hotel.
   - `ch-b01-chain-n-2-3`: Sharing a waiter is an implausible reason for two cafés to use the same logo.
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
