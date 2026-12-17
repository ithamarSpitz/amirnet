---
id: S10-T3
stage: 3
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S10-T2
allowed_paths:
  - src/learning/generatedItems.ts
  - src/learning/generatedItems.test.ts
  - src/learning/dayAssessment.ts
  - src/learning/dayAssessment.test.ts
  - src/learning/assessmentSession.ts
  - src/learning/assessmentSession.test.ts
  - src/learning/planToday.ts
  - src/learning/learning.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - src/screens/DayAssessment.tsx
  - src/learning/shownSentences.ts
  - src/learning/shownSentences.test.ts
  - src/screens/Dictionary.tsx
  - src/screens/reference.test.tsx
  - src/screens/DayAssessment.test.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/app/router.ts
  - src/app/router.test.ts
  - src/App.tsx
  - src/App.test.tsx
  - src/locales/he/today.json
  - src/locales/he/assessment.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every learning day ends with a short assessment of that day's words, with fresh questions
and independent written recall; finishing the last task leads straight into it, and the
day is complete only after it (DEC-35 item 06).

## Background

DEC-35 item 06 and the operator's note: finishing the last task leads straight into the
assessment, never a "done" message first. S10-T1 added learning days, the task kind
`day_assessment`, `markDayAssessed` and `assessed_at`. S10-T2 added
`src/learning/generatedItems.ts` and the same-day recall. S09-T1 added resumable
assessment sessions (`src/learning/assessmentSession.ts`) and S09-T2 shuffled options.
Each sense has 4-5 batch families; delayed checks need unseen ones
(`listSeenFamilies()`, any phase), so the assessment uses generated items only.

## Decisions (do not reopen)

1. Every plan that has at least one task whose id starts with `learn:`, `recall:` or
   `check:` (decide by id prefix; carried tasks have kind `prior_learner_action`) ends
   with one `day_assessment` task, id `assess`, always last. The plan id appears only in
   the session id `day:<planId>` and the slot prefix. Finishing it calls
   `completeTask(planId, "assess")` and then `markDayAssessed(planId)`.
   `startNextLearningDay` (S10-T1) additionally requires `assessedAt` to be set.
2. Items (built in `src/learning/dayAssessment.ts`), for the senses studied or checked in
   this learning day, never an exercise already shown in this day:
   - `genCloze(sense)`: typed recall from the sense's `example` sentence with the target
     word blanked, plus first letter, letter count and part of speech;
   - `genGlossChoice(sense, others)`: choice "which English word means <Hebrew gloss>",
     options the target lemma and up to three other lemmas from the day (or the pack when
     the day has fewer), shuffled per attempt;
   - `genGlossMatch(senses)`: a match exercise pairing up to four of the day's lemmas
     with their Hebrew glosses (template `suitcase`).
   Formats: the assessment uses at least three formats (written recall cloze, gloss
   choice, gloss match) whenever the day has enough senses (two or more for the match);
   written recall is always included.
   Fresh sentences (operator's requirement, from the learner's "fresh questions,
   different sentences"): a cloze never uses a sentence the learner already saw this
   learning day. New `src/learning/shownSentences.ts` records, per learning day, every
   sentence shown: prompts and passages of exercises shown in this plan's tasks and
   feedback, and the example sentence of every Dictionary entry displayed while this day
   is current (`Dictionary.tsx` reports what it displays). The cloze uses the sense's
   `example` if not shown; otherwise the stem of one of that sense's batch exercises from
   a family already seen (`listSeenFamilies()`) whose sentence was not shown this day;
   if no unseen sentence exists, that sense's cloze is dropped (the sense is still
   covered by the other formats).
   Ids `gen:cloze:<senseId>` / `gen:gloss:<senseId>` / `gen:match:<planId>`, families
   `<senseId>-gen-cloze` / `<senseId>-gen-gloss` / `<firstSenseId>-gen-match`; generated families never count as seen for delayed checks.
   Selection order: one cloze per studied sense (new words first, then checked words);
   then gloss-choice items; the total is capped at 12 and the cap wins (with more than 12
   studied senses, the 12 newest words get a cloze and no gloss items are added). Results are recorded with phase `practice` (they do not replace the delayed
   checks), slot `<planId>:assess|<itemId>`.
3. The assessment is an assessment session (S09-T1): `assessmentId` `day:<planId>`,
   keyed by the plan's `localDay` (not today's calendar date), and stale-session cleanup
   never removes the session of a plan that is not yet assessed; it resumes at the same
   question after navigation, refresh or reopening (also after midnight); retry is safe.
4. Flow: when the learner finishes the last non-assessment task in Play, the app goes
   straight to the assessment screen (route `assessment`), with no completion message in
   between. Today shows the assessment as the remaining task until it is done. After the
   last assessment answer is saved, call `markDayAssessed(planId)`; only then is the
   learning day complete. The country-unlock message that Play's completion screen showed
   (`play.unlocked`) is shown on the assessment's completion screen instead, whenever an
   unlock was recorded during that learning day (test it). The completion screen after
   the assessment is the daily report
   (S10-T4); in this task show a minimal summary (score) with the temporary "next
   learning day" button from S10-T1.

## Acceptance criteria

1. Unit tests: items are only for the day's senses, never repeat an exercise shown that
   day, follow the selection order and the 12-question cap, use no batch family, and use
   at least three formats including written recall when the day has two or more senses.
1a. Test: when a sense's example sentence was shown that day (in an exercise or in the
   Dictionary), its cloze uses a different, unshown sentence, or is dropped when none
   exists; never the shown sentence.
2. App/Play test: finishing the last task opens the assessment directly (no "done"
   message is ever rendered in between).
3. The day is not complete (Today shows the assessment pending, `assessed_at` null) until
   the assessment is finished; after it, `markDayAssessed` was called once.
4. Resume test: answer two assessment questions, navigate away and back, continue at the
   third.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**` and pack Hebrew data. Never weaken a test.
- Do not commit; the harness owns commits.
