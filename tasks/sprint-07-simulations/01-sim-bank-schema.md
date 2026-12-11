---
id: S07-T1
stage: 1
model_class: worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/sim/bank.ts
  - src/sim/bank.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
  - docs/spec/02-exam-profile.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The simulation test bank has a typed format, a loader that hides unreviewed banks, and a
validator that keeps it separate from the practice bank.

## Background

Spec §8: the test bank is separate from the practice bank; each section has id, type,
level, question list, time and version. DEC-31 in `docs/decisions.md` fixes the v1
scope (core sections only) and the seed inventory. DEC-30 review gating: files carry
`review_status`, and only `passed` content shows unless `VITE_SHOW_PENDING_CONTENT` is
`"true"`. `src/content/countryPack.ts` is the model for `import.meta.glob` loading and
for the gating. Bank files live at `content/simulations/<bankId>.json` with Hebrew
partners at `content/simulations/he/<bankId>.json`. The exam profile (`src/core/examProfile.ts`, `DEFAULT_PROFILE`) gives
the question count per core section type.

## Decisions (do not reopen)

0. New files: `src/sim/bank.ts` and `src/sim/bank.test.ts`. No bank file is written in
   this task (S07-T2 writes the first one); the loader must work with zero files.
1. Types, exported from `bank.ts`:
   - `SimSectionType = "sentence_completion" | "reading" | "restatement"`;
   - `SimLevel = 1 | 2 | 3` (1 easier, 2 medium, 3 harder);
   - `SimQuestion = { id: string; stem: string; options: string[]; answer: number }`;
   - `SimSection = { id: string; type: SimSectionType; level: SimLevel; version: number;
     passage: string | null; questions: SimQuestion[] }`;
   - `SimBankFile = { bankId: string; version: number; review_status:
     "pending_cross_provider" | "passed" | "rejected"; sections: SimSection[] }`;
   - `SimBankHebrew = { bankId: string; explanations: Record<string, string> }` (key:
     question id);
   - `SimBank = { bankId: string; version: number; sections: SimSection[];
     explanations: Record<string, string> }`.
2. Files: the bank JSON files and their Hebrew partners in the folders named in
   Background, loaded with `import.meta.glob(..., { eager: true })`.
   `loadSimBank(options?: { includePending?: boolean; files?: SimBankFiles }):
   SimBank | null` returns the highest-version bank that passes the gate, else `null`.
   `includePending` defaults to `import.meta.env.VITE_SHOW_PENDING_CONTENT === "true"`.
   `files` lets tests inject `{ banks: Record<string, unknown>; hebrew: Record<string,
   unknown> }`.
3. `bankProblems(bank: SimBankFile, he: SimBankHebrew | undefined, practiceTexts:
   string[]): string[]`, one readable message per problem:
   - `bankId` matches `he.bankId`; every section id and question id is unique across
     the bank and starts with `sim-`;
   - question count per type equals the profile's core section of that type (from
     `DEFAULT_PROFILE`: sentence completion 4, reading 5, restatement 3);
   - `reading` has a `passage` of 120 to 300 English words; other types have `passage:
     null`;
   - exactly 4 options, non-empty and distinct after trimming and lower-casing;
     `answer` is an integer 0–3;
   - `sentence_completion` stems contain exactly one blank written `____` (four
     underscores);
   - every question has a non-empty Hebrew explanation and `he` has no extra keys;
   - no stem or passage repeats a practice text: a stem or passage whose
     normalised form (lower-case, whitespace collapsed, punctuation removed) equals any
     normalised `practiceTexts` entry is a problem;
   - `review_status` is one of the three values.
4. `inventoryProblems(bank: SimBankFile): string[]` checks the DEC-31 seed rule: each
   level has at least 3 `sentence_completion`, 1 `reading` and 2 `restatement`
   sections.
5. `loadSimBank` skips a bank with any `bankProblems` (with an empty `practiceTexts`
   list) and never throws on malformed JSON shapes; it treats them as problems.
6. Brief-check answers:
   - Option sets are not compared: only stems and passages are checked against practice texts.
   - `includePending` reveals `pending_cross_provider` only; `rejected` banks are never loaded.
   - Section ids and question ids share one namespace; each id appears once in the bank.
   - A Hebrew partner is matched by its `bankId` field; a partner file whose basename differs from its `bankId` is a problem.
   - Passage words = whitespace-separated tokens that contain a letter. A missing or non-string passage gives one message.
   - Bank and section `version` are positive integers; section versions are independent of the bank version. On a version tie the bank whose `bankId` sorts last wins.
   - `inventoryProblems` does not block loading; only `bankProblems` does.

## Acceptance criteria

1. `bank.test.ts` builds a small valid fixture bank (synthetic English) that has no
   problems, then breaks one rule at a time and gets a message for each rule in
   Decision 3 and 4.
2. A stem equal to a practice text up to case, spacing and punctuation is reported.
3. `loadSimBank` with injected files: a pending bank is `null` by default and returned
   with `includePending: true`; a `passed` bank is returned; with two passing banks the
   higher version wins; with no files it returns `null`.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
