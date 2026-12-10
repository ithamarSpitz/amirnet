---
id: S03-T4
stage: 1
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/i18n/index.ts
  - src/i18n/i18n.test.ts
  - src/app/router.ts
  - src/app/router.test.ts
  - src/styles/app.css
  - src/locales/he/nav.json
context:
  - architecture
  - decisions
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:hebrew
---

# Goal

Every Hebrew locale file is picked up automatically, the app has a small hash router for
its screens, and one stylesheet gives an accessible RTL layout with no horizontal scroll
at 360 px.

## Background

`docs/spec/07-screens-and-ui-states.md`: screens include Home (today), Journal,
Dictionary, Notebook, Settings, Game; targets are WCAG 2.2 AA (contrast, visible focus,
keyboard, labels, text zoom, no meaning by colour alone) and widths 360 px and 1280 px
with no horizontal page scroll. DEC-03 in `docs/decisions.md`: UI text is Hebrew RTL and
lives only in `src/locales/he/**`; English content is LTR. Today `src/i18n/index.ts`
imports `common.json` and `auth.json` by name; sprint 3 tasks will each add their own
locale file in parallel, so the loader must not need editing per file. The app is a
static site on GitHub Pages (DEC-16), so routing uses the URL hash.

## Decisions (do not reopen)

1. `src/i18n/index.ts` loads every JSON file in `src/locales/he/` with `import.meta.glob(...,
   { eager: true, import: "default" })` into one flat table. It exports `t(key)` with
   today's behavior (`[[key]]` when missing) and `findDuplicateKeys(files: Record<string,
   Record<string, string>>): string[]`; loading throws an `Error` naming the key when
   two files define the same key. `MessageKey` becomes `string`.
2. `src/locales/he/nav.json` holds `nav.dictionary`, `nav.notebook`, `nav.settings`
   and `nav.diagnosis`. `nav.today` and `nav.journal` stay in `common.json` (one
   definition per key).
3. `src/app/router.ts` exports `type Route = { name: "today" } | { name: "journal" } | {
   name: "dictionary"; query: string } | { name: "notebook" } | { name: "settings" } | {
   name: "diagnosis" } | { name: "play"; taskId: string } | { name: "signup" }`, `parseHash(hash: string):
   Route` (empty or unknown → `today`; `#play/<id>` with a URL-decoded id; `#dictionary?q=`
   with a decoded query) and `routeToHash(r: Route): string`, its inverse.
   Malformed percent-encoding (`decodeURIComponent` throws) or an empty play id → `today`;
   `parseHash` never throws.
4. `src/styles/app.css`: system font stack; `box-sizing: border-box`; `max-width: 100%`
   for images and media; body text at least 16 px; a visible `:focus-visible` outline;
   a single column under 768 px and a two-column `.layout` above it; `overflow-wrap:
   anywhere` for long English words; `[dir="ltr"]` blocks with `text-align: left`.
   Colours meet 4.5:1 contrast for body text. It is imported once from `src/main.tsx`
   by a later task, not here.

## Acceptance criteria

1. `src/i18n/i18n.test.ts`: `t` returns values from `common.json`, `auth.json` and
   `nav.json`, and `[[x]]` for a missing key.
2. `findDuplicateKeys` returns the duplicated key for two tables sharing one and `[]`
   otherwise; no duplicate exists across the real locale files.
3. `src/app/router.test.ts`: `parseHash` handles `""`, `"#journal"`, `"#play/abc%2F1"`,
   `"#dictionary?q=rail%20way"`, `"#signup"` and an unknown hash; `parseHash(routeToHash(r))` equals
   `r` for every route kind.
4. Existing `src/App.test.tsx` and `src/screens/SignIn.test.tsx` still pass unchanged.
5. `npm run build` succeeds.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `src/locales/he/**`. No new dependencies (no router or CSS library).
- Do not commit; the harness owns commits.
