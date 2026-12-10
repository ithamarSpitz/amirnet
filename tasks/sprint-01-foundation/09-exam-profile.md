---
id: S01-T9
stage: 3
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S01-T2
allowed_paths:
  - content/exam-profiles/amirnet-2026-12.json
  - src/core/examProfile.ts
  - src/core/examProfile.test.ts
context:
  - architecture
  - decisions
  - docs/spec/02-exam-profile.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The AmirNet exam structure exists as one versioned data record with a validator that
rejects any profile whose core does not add up to 23 questions and 39 minutes.

## Background

`docs/spec/02-exam-profile.md` §2.1 and DEC-10 in `docs/decisions.md`: core positions 1,
2 and 6 are sentence completion (4 questions, 4 minutes each); position 3 is reading (5
questions, 15 minutes); positions 4 and 5 are restatement (3 questions, 6 minutes each).
Total 23 questions, 39 minutes. After the core comes either two experimental sections
(possibly of the same type) chosen from lecture/conversation (5 questions over 3
recordings, 7 minutes), listening text continuation (4 questions, 4 minutes), word
formation (4 questions, 3 minutes) and grammar in context (4 questions, 4 minutes); or one
writing task of 90–120 words in 12 minutes. Speaking is not included. The profile is
data so a later official change becomes a new version, not a code change. Sources: NITE
pages listed in `docs/spec/02-exam-profile.md`.

## Decisions (do not reopen)

1. `content/exam-profiles/amirnet-2026-12.json` holds `{ "id":
   "amirnet-2026-12", "version": 1, "effectiveFrom": "2026-04-19", "sources":
   ["https://www.nite.org.il/other-tests/amirnet/tips/",
   "https://www.nite.org.il/other-tests/amirnet/faq/",
   "https://www.nite.org.il/news/notice-260326/"], "core": [six sections], "tail": { "experimental": {
   "count": 2, "sameTypeAllowed": true, "types": [four section types] }, "writing": {
   "minutes": 12, "minWords": 90, "maxWords": 120 } } }`. English only.
2. A section is `{ "position": number, "type": SectionType, "questions": number,
   "minutes": number }`; experimental types carry `questions` and `minutes` too.
   `SectionType` is `"sentence_completion" | "reading" | "restatement" |
   "lecture_conversation" | "listening_continuation" | "word_formation" |
   "grammar_in_context"`.
3. `src/core/examProfile.ts` exports the TypeScript types, `DEFAULT_PROFILE` (the JSON
   imported statically) and `validateExamProfile(p: ExamProfile): string[]` returning
   English error messages, empty when valid.
4. Validation rules: core positions are exactly 1–6, each once; core questions sum to 23
   and minutes to 39; each position's type, questions and minutes match Background;
   `sameTypeAllowed` is true; experimental `count` is 2 and
   `types` contains the four listening/word/grammar types; writing minutes 12 and words
   90–120; `version` is a positive integer.
5. Export `coreTotals(p)` returning `{ questions, minutes }`.

## Acceptance criteria

1. `src/core/examProfile.test.ts` shows `validateExamProfile(DEFAULT_PROFILE)` returns
   `[]` and `coreTotals(DEFAULT_PROFILE)` is `{ questions: 23, minutes: 39 }`.
2. Changing position 3 to 4 questions yields an error mentioning the question total.
3. Removing position 6 or duplicating position 2 yields a positions error.
4. A writing tail of 80–120 words yields an error.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No exam questions or text copied from NITE; structure only. No Hebrew characters.
- Do not commit; the harness owns commits.
