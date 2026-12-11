---
id: S07-T2
stage: 2
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on:
  - S07-T1
allowed_paths:
  - content/simulations/bank-v1.json
  - content/simulations/he/bank-v1.json
  - src/sim/bankContent.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
  - docs/spec/02-exam-profile.md
  - docs/spec/04-content-and-quality.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The first simulation test bank `bank-v1` holds enough original, exam-style sections for
one fresh simulation along any branching path, and waits for a cross-provider review.

## Background

DEC-31 (v1 scope and seed inventory), DEC-29 and DEC-30 (written by a harness coder,
`review_status` gating) and DEC-11 (simulations are original items that follow the
published exam format; never copy or imitate NITE items one by one). S07-T1 defined the
format, `bankProblems` and `inventoryProblems` in `src/sim/bank.ts`. Exam profile
(spec §2.1): sentence completion has 4 questions, reading has 5 questions on one
passage, restatement has 3 questions. The Switzerland batches in
`content/countries/switzerland/` and the sample pack are the practice bank; nothing
from them may be reused here.

## Decisions (do not reopen)

0. New files: `content/simulations/bank-v1.json`, `content/simulations/he/bank-v1.json`
   and `src/sim/bankContent.test.ts`.
1. `bankId` `bank-v1`, `version` 1, `review_status` `pending_cross_provider`.
2. Exactly 18 sections: for each level 1, 2 and 3, three `sentence_completion`, one
   `reading` and two `restatement` sections (69 questions). Ids: `sim-<type
   initials>-l<level>-<n>`, for example `sim-sc-l2-3`, `sim-rd-l1-1`, `sim-rs-l3-2`;
   question ids append `-q<n>`.
3. Item style:
   - Sentence completion: one English sentence with `____` for a single missing word or
     short phrase; four options of the same part of speech; exactly one fits meaning and
     grammar; distractors are plausible but clearly wrong in context.
   - Restatement: a one- or two-sentence statement as the stem, then four options; the
     right option keeps the meaning (negation, quantity, modality, cause, time and
     contrast must match); each distractor changes exactly one of those.
   - Reading: an original passage of 180–260 words on a neutral general topic (science,
     history, society, travel; no exam-taking, no politics or religion), with 5
     questions: main idea, a detail, a reference (what a word like "it" or "this"
     refers to), meaning in context and an inference. Each answer is supported by the
     passage.
   - Levels: level 1 uses everyday vocabulary (NGSL ranks up to about 1500) and simple
     clauses; level 2 adds NGSL ranks 1501–2800 and one subordinate clause; level 3
     adds academic words (NAWL) and denser sentences. Spread right answers so each
     index 0–3 is right in 15–20 of the 69 questions.
4. Hebrew file: for each question one short explanation (1–2 sentences) of why the
   right option is right, naming the cue in the stem or passage. English words may
   appear inside the Hebrew explanation when quoting.
5. `bankContent.test.ts` loads both files directly (not through the gate) and asserts
   `bankProblems(bank, he, practiceTexts)` and `inventoryProblems(bank)` are empty.
   `practiceTexts` = every `prompt` and non-null `passage` of every choice and typed
   exercise in the Switzerland batches and the sample pack (read the JSON files with
   `import.meta.glob`, pending included).
6. Brief-check answers:
   - S07-T1 is merged before this task starts (stage 2); use its real exports.
   - `practiceTexts` also includes every sense `example` in the Switzerland batches and sample pack and every chapter `passage` in the Switzerland story files.
   - The test also enforces 180–260 words per reading passage and the right-answer spread; vocabulary level bands are left to the cross-provider review.
   - Sample pack: every JSON file directly in the samples folder (not its `he/` folder).

## Acceptance criteria

1. `bankContent.test.ts` passes with no problems and asserts 18 sections, 69 questions
   and the right-answer index spread from Decision 3.
2. Every item is original English written for this task; no sentence copies the
   practice bank or any published exam item.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
