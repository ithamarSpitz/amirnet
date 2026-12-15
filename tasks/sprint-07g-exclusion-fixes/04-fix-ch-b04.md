---
id: S07G-T4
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

DEC-32 (2026-12-13): the Codex review and an uncapped sweep listed every faulty exercise;
each is listed in the file's `excluded_by_review` with its finding and is hidden from
learners. The rest of the batch is live. The original brief still applies:
`tasks/sprint-05-content-switzerland/06-batch-ch-b04.md`, `tasks/sprint-07b-review-fixes/04-fix-ch-b04.md` and `tasks/sprint-07c-exclusion-fixes/04-fix-ch-b04.md`.

## Decisions (do not reopen)

1. Exercises to fix (31), with the finding that holds each back (second uncapped sweep, 2026-12-14):
   - `ch-b04-guarantee-v-2`: “Guaranty,” a less common verb spelling, also fits the sentence and the clue.
   - `ch-b04-till-prep-1`: The informal spelling “til” also starts with “ti” and fits the sentence.
   - `ch-b04-till-prep-2`: The informal spelling “til” also starts with “ti” and fits the sentence.
   - `ch-b04-judgment-n-3`: “The guide showed good luck” is unidiomatic because people have good luck rather than demonstrate it through a decision.
   - `ch-b04-odd-adj-1`: The colloquial adjective “off,” meaning strange or amiss, also fits the sentence and the three-letter clue.
   - `ch-b04-odd-adj-2`: “Off” also fits the three-letter clue because “an off sound” can mean a sound that seems wrong or unusual.
   - `ch-b04-approve-v-1`: “Approbate” also starts with “ap” and means to approve or sanction officially.
   - `ch-b04-approve-v-2`: “Approbated” also fits the prefix, past-tense clue, and meaning.
   - `ch-b04-definition-n-1`: “Definiens,” the expression that defines a term, also fits the sentence and the prefix.
   - `ch-b04-definition-n-3`: Spelling the word backwards is an implausible response to a request for its definition.
   - `ch-b04-elect-v-3`: Buying the town hall is an implausible way to become mayor.
   - `ch-b04-atmosphere-n-3`: A broken heater is an implausible interpretation of the writer’s description of a warm atmosphere.
   - `ch-b04-atmosphere-n-2-3`: Empty space beyond the Moon is implausible as a layer that protects Earth.
   - `ch-b04-farmer-n-3`: Selling watches to tourists is an implausible distractor in a passage about a farmer carrying milk and talking about his cows.
   - `ch-b04-comparison-n-2`: “Comparative analysis” also starts with “com” and describes examining similarities and differences between the villages.
   - `ch-b04-comparison-n-3`: A map displaying tourist counts for both summers can also show the reported decline.
   - `ch-b04-characteristic-n-3`: A boundary drawn around the lake is an implausible interpretation of its clear green water.
   - `ch-b04-license-n-3`: Owning the entire lake is an implausible implication of a boat operator’s license, and the Hebrew feedback overstates the case by saying the license has no connection to age.
   - `ch-b04-narrow-adj-3`: A lower speed limit is an implausible explanation for why a driver must stop and wait.
   - `ch-b04-succeed-v-1`: “Saw success” also starts with “s,” is in the past tense, and fits the sentence.
   - `ch-b04-succeed-v-2-3`: Helping his father win a game is an implausible interpretation of succeeding him as king.
   - `ch-b04-identity-n-1`: The Hebrew gloss uses the malformed phrase “[Hebrew word]” for “who a person is.”
   - `ch-b04-identity-n-2`: The Hebrew gloss uses the malformed phrase “[Hebrew word]” for “who a person is.”
   - `ch-b04-identity-n-3`: The Hebrew feedback asserts that the officer did not check the passport’s age, although the passage only states what she wanted to check, and the shared gloss uses the malformed phrase “[Hebrew word].”
   - `ch-b04-desk-n-3`: The train platform is an implausible distractor for the location of a clerk seated inside the hotel.
   - `ch-b04-permit-v-3`: “Cameras are sold here” is an implausible reading of a sign that prohibits cameras.
   - `ch-b04-permit-n-2-1`: “Permission letter” also fits the prefix and can refer to written authorization from the park office.
   - `ch-b04-permit-n-2-3`: Driving a car across the glacier is an implausible activity to authorize in the camping context.
   - `ch-b04-seriously-adv-3`: The Hebrew feedback misleadingly treats being funny as the opposite of speaking seriously, although earnest speech can still be funny.
   - `ch-b04-wild-adj-3`: The goats’ small size is an implausible explanation for why the writer calls them wild.
   - `ch-b04-judgment-n-4`: The definition of “farmer” also covers ordinary pet owners, and the Hebrew gloss for “identity” uses the malformed phrase “[Hebrew word].”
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
