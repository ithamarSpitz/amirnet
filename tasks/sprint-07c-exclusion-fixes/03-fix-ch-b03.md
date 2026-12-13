---
id: S07C-T3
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

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/05-batch-ch-b03.md` and `tasks/sprint-07b-review-fixes/03-fix-ch-b03.md`.

## Decisions (do not reopen)

1. Exercises to fix (39), with the finding that holds each back:
   - `ch-b03-appearance-n-2`: The question leaves the sense of “appearance” unspecified, so the early-train arrival is also defensible
   - `ch-b03-consist-v-3`: The Hebrew explanation reduces “more than two hundred parts” to exactly two hundred
   - `ch-b03-combination-n-3`: The Hebrew explanation translates “three numbers” as “three digits,” although the lock could use multi-digit numbers
   - `ch-b03-brand-n-2`: “Branch,” “bridge,” and “border” are all implausible in the chocolate-brand context
   - `ch-b03-consist-v-2`: The distractors “consists six old carriages,” “The train consist,” and “consists with six old carriages” are ungrammatical.
   - `ch-b03-graduate-v-1`: The past-tense cue also allows “had graduated,” but the key accepts only “graduated.”
   - `ch-b03-brand-n-3`: Tourists manufacturing the watches is an implausible distractor, and the Hebrew feedback claims they did not make any watches when the passage only describes them buying some.
   - `ch-b03-moral-adj-2`: Checking the weather before leading a walk can also be a moral choice because the guide is responsible for the walkers’ safety.
   - `ch-b03-moral-adj-3`: The Hebrew feedback cites the clerk’s later thanks as grounds for ruling out an earlier request, but both could have happened.
   - `ch-b03-insist-v-1`: “Was insisting” also fits the sentence and the past-tense cue, but the key accepts only “insisted.”
   - `ch-b03-insist-v-2`: The distractors use ungrammatical constructions, and the Hebrew feedback implies that “insist on” always takes an -ing form even though it can also take a noun phrase.
   - `ch-b03-abuse-n-1`: The sentence leaves the number unspecified, so both “abuse” and “abuses” are defensible and accepted.
   - `ch-b03-abuse-n-2`: Moving out of the village is an implausible distractor because it has no connection to the fund or its use.
   - `ch-b03-abuse-n-3`: The Hebrew feedback claims the villagers did not pay more, but the passage only says they asked the mayor to set a fair price.
   - `ch-b03-ice-n-2`: “Icy” is ungrammatical after “covered with” without a noun, and “an ice” and “ices” are implausible for the frozen water on the path.
   - `ch-b03-principal-adj-3`: The Hebrew feedback says only pigeons visit the other squares and drops the passage’s qualifier “most days.”
   - `ch-b03-master-n-2`: “A rich customer of the shop” is an implausible distractor because it describes a customer instead of a kind of clockmaker.
   - `ch-b03-master-n-3`: The Hebrew feedback says the man repairs every watch in the valley, but the passage says he is capable of repairing any watch there.
   - `ch-b03-session-n-2`: “Drawing position” and “drawing sensation” are implausible names for the museum’s weekly activity.
   - `ch-b03-session-n-3`: The Hebrew feedback translates “watchmakers” as jewelers or goldsmiths.
   - `ch-b03-grade-n-2`: “Grave,” “grain,” and “graph” are all implausible completions for an exam result of ninety out of a hundred.
   - `ch-b03-nevertheless-adv-2`: “Because” cannot stand alone as a sentence connector before the comma in this construction.
   - `ch-b03-predict-v-3`: The Hebrew feedback describes someone causing the boat to sink, while the option only says the boat would sink.
   - `ch-b03-previously-adv-2`: The Hebrew feedback reverses the implication for “nearly a school” and fails to explain that “nearly” does not establish former use.
   - `ch-b03-protection-n-2`: “Projection,” “production,” and “prediction” are all implausible reasons to wear a thick hat against the cold.
   - `ch-b03-protection-n-3`: “Complete warmth from the cold” is an unnatural distractor, and the Hebrew feedback adds that the travellers brought the bread, which the passage does not say.
   - `ch-b03-rent-v-2`: “She sold a boat for the day” is an implausible distractor because an ordinary sale does not expire at the end of the day.
   - `ch-b03-rent-v-3`: The Hebrew feedback says the shop took back the equipment, but the passage only says the owner promised to take it back.
   - `ch-b03-shot-n-2`: An injection and a glass of liquor are implausible readings of “the perfect shot of the glacier.”
   - `ch-b03-shot-n-3`: The Hebrew feedback rules out Nina going home or visiting her grandmother, although the passage only says she sent the photograph that evening.
   - `ch-b03-shot-n-2-2`: “Have another shot tomorrow” can also mean get another injection if missing the train prevented her from reaching an appointment.
   - `ch-b03-appearance-n-3`: The Hebrew feedback treats the inn’s worn exterior as proof that it was neither grand nor clean outside, which the passage does not establish.
   - `ch-b03-reasonable-adj-2`: The claim that any price a café chooses is automatically fair is an implausible distractor.
   - `ch-b03-reasonable-adj-3`: “It was free” is an implausible distractor when the passage explicitly gives the price as two hundred francs.
   - `ch-b03-principal-n-2-2`: An afternoon visitor and a driver are implausible distractors for the person who leads a school.
   - `ch-b03-rent-n-2-3`: A separate heating bill every day is an implausible distractor for a regular payment on the flat.
   - `ch-b03-appearance-n-2-2`: Secretly watching from home is an implausible interpretation of making an appearance at a festival.
   - `ch-b03-appearance-n-2-3`: The Hebrew feedback claims the other musicians did not stop performing, which the passage does not establish.
   - `ch-b03-consist-v-4`: The Hebrew gloss also defines “consist of” as “be based on parts,” which confuses what something is made of with what it is based on.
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
