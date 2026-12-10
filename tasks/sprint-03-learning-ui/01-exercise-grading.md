---
id: S03-T1
stage: 1
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/content/exercise.ts
  - src/core/grading.ts
  - src/core/grading.test.ts
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Exercises have one typed model shared by content, games and grading, and
`grade(exercise, response)` decides correct or incorrect with deterministic local rules
only.

## Background

`docs/spec/06-game-world.md`: game templates (Suitcase pair matching, Café choosing the
meaning in context, Archive reading with evidence in the text, Word Factory word forms);
a game that measures only recognition never grants recall evidence. DEC-04 in
`docs/decisions.md`: no AI; feedback and grading are deterministic local checks. DEC-27:
the device grades and the server records the outcome. English item text is English;
Hebrew glosses and explanations live in Hebrew resource files, keyed by ids (DEC-03).
Sprint 1 types: `ContentItem` in `src/content/schema.ts`, `AttemptOutcome` in
`src/core/fsrs.ts` (both read only).

## Decisions (do not reopen)

1. `src/content/exercise.ts` exports `type Skill = "vocabulary" | "grammar" |
   "sentence_completion" | "reading" | "restatement"`, `type Template = "suitcase" |
   "cafe" | "archive" | "word_factory"`, and `type Exercise = ChoiceExercise |
   MatchExercise | TypedExercise` with a shared base `{ id: string; version: number;
   familyId: string; senseIds: string[]; evidenceType: "recall" | "comprehension";
   skill: Skill; template: Template; licence: { source: string; licence: string;
   attribution: string } }`.
2. `ChoiceExercise` adds `{ kind: "choice"; passage: string | null; prompt: string;
   options: string[]; correctIndex: number; evidence: { start: number; end: number } |
   null }` (`evidence` = character offsets in `passage`). `MatchExercise` adds `{ kind:
   "match"; pairs: { english: string; senseId: string }[] }` (the Hebrew side is the
   sense gloss, shown by the UI). `TypedExercise` adds `{ kind: "typed"; prompt: string;
   acceptedAnswers: string[] }`.
3. `type Response = { kind: "choice"; index: number } | { kind: "match"; pairs: Record<string,
   string> } | { kind: "typed"; text: string }` (match: english → chosen senseId).
4. `src/core/grading.ts` exports `normalizeAnswer(s: string): string` (trim, lower-case,
   collapse whitespace runs to one space, curly quotes and apostrophes to straight,
   drop one trailing `.`, `!` or `?`) and `grade(ex: Exercise, r: Response): "correct" |
   "incorrect"`: choice → index equals `correctIndex`; match → every pair mapped to its
   own `senseId`; typed → normalized text equals any normalized accepted answer. A
   response whose `kind` differs from the exercise's throws.
5. `exerciseProblems(ex: Exercise): string[]` returns English problems, empty when
   valid: `recall` evidence only with `kind: "typed"` (recognition never grants recall);
   `correctIndex` inside `options`; at least 2 options and 2 pairs; `evidence` inside
   `passage`; every pair `senseId` listed in `senseIds`.

## Acceptance criteria

1. `src/core/grading.test.ts`: `normalizeAnswer("  Despite  the RAIN. ")` is `"despite
   the rain"` and a curly apostrophe answer matches its straight form.
2. Choice, match and typed exercises each grade a right and a wrong response correctly;
   a match with one swapped pair is `incorrect`.
3. `grade` throws when the response kind does not match the exercise kind.
4. `exerciseProblems` flags a `choice` exercise with `evidenceType: "recall"`, an
   out-of-range `correctIndex`, evidence offsets beyond the passage and a pair sense not
   in `senseIds`; a valid exercise of each kind returns `[]`.
5. Pure module: no DOM, network, randomness or clock.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
