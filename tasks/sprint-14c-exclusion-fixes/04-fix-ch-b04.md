---
id: S14C-T4
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/batches/ch-b04.json
  - content/countries/switzerland/he/ch-b04.json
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

Every exercise of `ch-b04` held back by the cross-provider review (DEC-32) is fixed, so a
re-review can return it to the learner.

## Background

DEC-32 (2026-12-13): an uncapped Codex re-sweep (2026-12-20, every item checked) listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/06-batch-ch-b04.md`, `tasks/sprint-07b-review-fixes/04-fix-ch-b04.md`, `tasks/sprint-07c-exclusion-fixes/04-fix-ch-b04.md` and `tasks/sprint-07g-exclusion-fixes/04-fix-ch-b04.md`.

## Decisions (do not reopen)

1. Exercises to fix (12), with the finding that holds each back (Codex re-sweep, 2026-12-20):
   - `ch-b04-theme-n-1`: The misplaced “five-letter” clue describes the exhibition’s theme, “life in the mountains,” rather than the missing word.
   - `ch-b04-judgment-n-3`: Eyesight and hearing are implausible distractors for an explicitly described decision-making ability.
   - `ch-b04-odd-adj-2-3`: Being prime is also a defensible explanation because 17 is greater than two and every prime greater than two is odd.
   - `ch-b04-approve-v-3`: Losing or forgetting the plan are implausible interpretations of approving it.
   - `ch-b04-elect-v-3`: Being born in the village is an implausible explanation of how Anna became mayor.
   - `ch-b04-atmosphere-n-3`: An exact temperature of thirty degrees and a hut too crowded to enter are implausible interpretations of the quoted phrase.
   - `ch-b04-comparison-n-3`: A questionnaire could also be used to establish that visitor numbers declined, so the keyed answer is not unique.
   - `ch-b04-rely-v-2`: The prompt specifies five letters, but the accepted answer “relies” has six.
   - `ch-b04-succeed-v-2-3`: Living in the same house and defeating a reigning father in an election are implausible distractors for royal succession.
   - `ch-b04-permit-v-3`: The staff-only camera borrowing rule is an implausible interpretation of the prohibition.
   - `ch-b04-seriously-adv-3`: The Hebrew feedback treats nobody hearing the guide as an established fact, although the prompt says nothing about audibility.
   - `ch-b04-wild-adj-3`: Brown coats and eating the guide’s food are implausible explanations of why the goats were wild.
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

5. Codex review of the previous attempt (2026-12-14, FAIL). Fix every point; it supersedes
   nothing above, it only lists what is still wrong:

   1. [`ch-b04.json:392`] (content/countries/switzerland/batches/ch-b04.json:392) adds `guarantee-n-2`, but [`ch-b04-guarantee-v-3`] (content/countries/switzerland/batches/ch-b04.json:599) is its only exercise family. After all 48 findings are hypothetically removed, [`applyReviewExclusions`] (src/content/countryPack.ts:32) still hides this sense because it has fewer than three families, and consequently hides `ch-b04-guarantee-v-3`. Therefore that held-back exercise cannot return to learners, violating the goal and acceptance criterion 1. The passing tests validate filtered-pack consistency but do not assert that fixed IDs become visible after re-review.
   For this one: make `ch-b04-guarantee-v-3` reachable. Either give the new `guarantee-n-2` sense
   at least three exercise families with one recall and one comprehension exercise (new ids
   are allowed), or, if the exercise fits the existing verb sense, attach it there and drop the
   new sense. Check with `applyReviewExclusions` on a copy with the exclusion list emptied.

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
