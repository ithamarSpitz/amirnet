---
id: S01-T3
stage: 3
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on:
  - S01-T2
allowed_paths:
  - index.html
  - src/main.tsx
  - src/App.tsx
  - src/i18n/index.ts
  - src/locales/he/common.json
  - src/App.test.tsx
context:
  - architecture
  - decisions
  - docs/spec/01-scope-and-constraints.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

`npm run build` produces a right-to-left Hebrew app shell whose visible text comes only
from `src/locales/he/common.json`, with English content marked left-to-right.

## Background

The product UI is Hebrew right-to-left and English learning content is left-to-right
(`docs/spec/01-scope-and-constraints.md` §1, DEC-03 in `docs/decisions.md`). Hebrew text
may exist only in resource files; `npm run check:hebrew` (task S01-T2) allows
`src/locales/he/**`. The v0.3 prototype review found that English fragments inside a
Hebrew page lacked `lang="en"` (`docs/spec/11-operations-ownership-notifications.md`,
"Prototype fixes"). Task S01-T1 set up Vite, React 19, Vitest with jsdom and Testing
Library; there is no `index.html` yet, so `npm run build` cannot run until this task.

## Decisions (do not reopen)

1. `index.html` has `<html lang="he" dir="rtl">`, a viewport meta tag, a root
   `<div id="root">` and loads `/src/main.tsx` as a module. Its `<title>` must not
   contain Hebrew; use `AmirNet`.
2. `src/locales/he/common.json` is a flat JSON object of string keys to Hebrew strings.
   It contains at least: `app.title` (the Hebrew for "Journal Around the World"),
   `app.tagline` (Hebrew for "Preparing for AmirNet, one country at a time"),
   `nav.today` (Hebrew for "Today"), `nav.journal` (Hebrew for "Journal").
3. `src/i18n/index.ts` exports `t(key: string): string`, reading the bundled
   `src/locales/he/common.json` (static JSON import). A missing key returns `[[key]]`
   so it is visible and testable; it never throws. It also exports
   `type MessageKey = keyof typeof messages`.
4. `src/App.tsx` renders `<main dir="rtl" lang="he">` containing an `<h1>` with
   `t("app.title")`, a paragraph with `t("app.tagline")`, a `<nav>` with the two nav
   labels, and one English sample sentence wrapped in an element with `lang="en"` and
   `dir="ltr"` (the sentence: `The journal is waiting for you.`). No other visible
   text; no Hebrew literals in `.tsx` or `.ts` files.
5. `src/main.tsx` mounts `<App />` into `#root` with `createRoot` in `StrictMode`.

## Acceptance criteria

1. `src/App.test.tsx` (jsdom) renders `<App />` and finds the `main` element with
   `dir="rtl"` and `lang="he"`, an `h1` whose text equals `t("app.title")`, and the
   English sample inside an element with `lang="en"` and `dir="ltr"`.
2. The test shows `t("missing.key")` returns `[[missing.key]]`.
3. `npm run build` succeeds and writes `dist/index.html` with `lang="he"` and
   `dir="rtl"` on the `html` element.
4. `npm run check:hebrew` passes: the only Hebrew is in `src/locales/he/common.json`.
5. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew characters only in `src/locales/he/common.json`.
- No network calls, no analytics, no AI services.
- Do not commit; the harness owns commits.
