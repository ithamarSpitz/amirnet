---
id: S01-T2
stage: 2
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S01-T1
allowed_paths:
  - scripts/check-hebrew.ts
  - scripts/check-hebrew.test.ts
  - package.json
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`npm run check:hebrew` fails with a list of offending files whenever Hebrew text appears
outside the allowed Hebrew resource locations, and passes on the current repository.

## Background

The user requires that nothing in this repository contains Hebrew except resource files
(DEC-03 in `docs/decisions.md`). The UI is Hebrew, so Hebrew UI strings will live in
`src/locales/he/**`, and Hebrew learning content (glosses, explanations, story text) in
`content/**/he/**`. Everything else — code, comments, docs, specs, briefs, tests — stays
English. Today the repository contains no Hebrew at all. Task S01-T1 created
`package.json` with `lint`, `typecheck`, `test` scripts and a `tsconfig.json` that
type-checks `scripts/`; Node 22 runs `.ts` files directly via type stripping.

## Decisions (do not reopen)

1. Hebrew means any character matching the regular expression `/\p{Script=Hebrew}/u`.
2. Allowed locations, checked on repository-relative paths with `/` separators:
   - any path starting with `src/locales/he/`;
   - any path under `content/` that has a path segment exactly equal to `he`
     (for example a glosses file inside a country's `he` folder).
3. Files checked: the output of `git ls-files --cached --others --exclude-standard`
   (tracked plus untracked, not ignored), run from the repository root. Skip files that
   no longer exist on disk and binary files (any file containing a NUL byte in its first
   8 KiB).
4. `scripts/check-hebrew.ts` exports two pure functions used by the tests:
   - `isAllowedHebrewPath(path: string): boolean`
   - `findHebrewViolations(files: { path: string; content: string }[]): { path: string;
     line: number }[]` — one entry per offending file, `line` is the 1-based first line
     containing Hebrew; allowed paths are never reported.
5. When run as a program through the npm script it prints each violation as
   `path:line` and exits with code 1, or prints nothing and exits 0. The main block runs
   only when the file is the entry module, so importing it in tests has no side effects.
   The script itself must contain no Hebrew characters: build test strings from code
   points (for example `String.fromCodePoint(0x05d0)`).
6. Add the npm script `"check:hebrew": "node scripts/check-hebrew.ts"` to `package.json`;
   change nothing else in `package.json`.

## Acceptance criteria

1. `scripts/check-hebrew.test.ts` shows `isAllowedHebrewPath` is true for the input
   strings "src/locales/he/common.json" and "content/countries/japan/he/story.json",
   and false for "src/App.tsx", "docs/spec/01-scope-and-constraints.md",
   "content/he.json" and "src/locales/hebrew/x.json" (plain test inputs; none of these
   files is created or edited).
2. The tests show `findHebrewViolations` reports a file with Hebrew on line 3 as
   `{ path, line: 3 }`, ignores the same content under an allowed path, and returns an
   empty list for English-only input.
3. `npm run check:hebrew` exits 0 on the repository as it stands after this task.
4. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No literal Hebrew characters in any file this task writes.
- Do not commit; the harness owns commits.
