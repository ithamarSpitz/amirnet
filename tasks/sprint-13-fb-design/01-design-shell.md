---
id: S13-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/styles/app.css
  - src/styles/theme.css
  - src/main.tsx
  - src/App.tsx
  - src/App.test.tsx
  - src/app/Shell.tsx
  - src/app/shell.test.tsx
  - src/app/theme.ts
  - src/app/theme.test.ts
  - src/locales/he/nav.json
  - src/locales/he/common.json
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
  - docs/spec/07-screens-and-ui-states.md
  - docs/spec/14-approved-prototype-and-review.md
  - docs/design/README.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

The app gets the agreed travel-journal look: the v0.3 prototype's design tokens with a
cheerful palette per country, a journal-style shell with a sidebar on desktop and a top
bar plus bottom navigation on mobile (DEC-35 item 02).

## Background

DEC-35 item 02: restore the agreed travel-journal design; follow the layout, the
country-specific cheerful palettes, the illustrated guide, progress displays and
responsive desktop and mobile layouts; preserve all learning functionality. Design
baseline: the approved v0.3 prototype (SPEC Appendix C). Its full CSS, which has no
Hebrew, is in `docs/design/prototype-v03.css`; `docs/design/README.md` describes the
references. Reference images (read them; never copy them into the repo):
`/home/ubuntu/projects/amirnet-source/feedback-v10/image2.png` (desktop dashboard,
Switzerland palette), `image3.png` (same, Japan palette), `image4.png` (journal and
journey), `image5.png` (mobile dashboard, bottom navigation). The prototype HTML with
its Hebrew strings is at `/home/ubuntu/projects/amirnet-source/AMIRNET_SPEC_v0.11_UNIFIED.he.md`
lines 2117-2205 (read only). Today the app is a plain `<main>` with a header and a link
list (`src/App.tsx`, `NAV`), styled by `src/styles/app.css`. The current country is the last open country,
`open[open.length - 1]` in `App.tsx` (the same country the Journal shows as active),
not `pack.countryId` of the combined pack (which skips countries without a loaded
pack).

## Decisions (do not reopen)

1. Tokens: `src/styles/theme.css` takes the prototype's `:root` variables and the
   `:root[data-country="england"|"italy"|"japan"]` palettes as they are (Switzerland is
   the default `:root`), imported before `app.css`. Use system fonts only (Arial /
   "Noto Sans Hebrew" / sans-serif as in the prototype, Georgia for English text); no web
   fonts, no CDN, no new dependencies.
   Exceptions to "as they are": where a palette fails the contrast rule in Decision 4,
   darken `--sideactive` and `--sidehover` (and only these) until it passes; today
   Switzerland's `#247c95` (about 4.4:1) and Italy's `#4a8450` (about 4.1:1) fail with
   the nav text.
   `app.css` cleanup (the old base styles would override the theme because `app.css` is
   imported later): remove its `:root` variables that clash with the theme (`--bg`,
   `--muted`, `--accent`, `--line`, `--shadow`; the old link/focus/button meaning of
   `--accent` becomes `--link` or uses `--green`, because in the theme `--accent` is the
   light ribbon colour and white text on it fails contrast), remove the `main`
   max-width, the element-level `section`/`form` card rules and the old `header` rules,
   and delete the game block (fixed colours; S13-T4 rebuilds game styles in
   `screens.css`). Games must stay usable in between (plain buttons are enough).
2. Theme follows the journey: `src/app/theme.ts` sets `document.documentElement.dataset
   .country` to the current country id (switzerland, england, italy, japan; unknown ids
   fall back to the default). There is no colour picker (the prototype's selector was a
   demo); the top bar shows the current country's flag and name instead.
3. Shell (`src/app/Shell.tsx`, used by `App.tsx`): desktop (wider than 800px, the prototype breakpoint) a sticky sidebar
   like the prototype (brand mark and title, nav grouped under small section labels:
   daily, learning, personal library, measurement; active item highlighted; sign-out
   and version note at the foot) and a top bar (breadcrumb of the current screen,
   country tag); main content max 1120px. Mobile (800px and narrower): a compact top bar and a
   fixed bottom navigation with the five main destinations (Today, Journal, Progress,
   Dictionary, More); "More" opens a list of the remaining destinations. Every existing
   route stays reachable; the hash routes do not change.
   Markup pinned so the shared tests keep working (jsdom ignores CSS, so both
   navigations are in the DOM; `src/smoke.test.tsx` and `src/screens/SignIn.test.tsx`
   are not in this task's paths):
   - The brand title is the page's first `<h1>` with the `app.title` text.
   - Nav items are `<a href>` elements, never inside `<li>`.
   - The brand `<h1>` contains only the `app.title` text (the tagline sits outside
     it) and is the only heading with that name (`App.test.tsx:154`,
     `SignIn.test.tsx:90`); the mobile top bar shows the title as non-heading text.
   - The sidebar nav and the bottom bar are two `<nav>` elements. The sidebar `<nav>`
     keeps `aria-label={t("app.nav")}` (key in `play.json`); update
     `App.test.tsx:170` to `getByRole("navigation", { name: t("app.nav") })`, still
     expecting 10 links. The bottom bar gets its own label (new key in `nav.json`) and
     holds only the five main destinations.
   - The "More" list, its links and the mobile sign-out are rendered only while More
     is open, so by default the sign-out button exists once. Link queries by name in
     the shared tests must still find exactly one link (today they only query
     destinations that are not in the bottom bar).
   - Sign-out: in the sidebar foot (desktop) and inside the mobile More list, with
     only one in the DOM while More is closed.
   - Do not change `<Today>`'s props; S13-T2 adds a `countryId` prop and passes it
     from `App.tsx`.
4. Accessibility: `dir="rtl" lang="he"` stays on the `<main>` element in both the
   signed-in shell and the signed-out branch (`App.tsx:487`, `App.tsx:556`;
   `App.test.tsx:151-153` and `SignIn.test.tsx:81` read it there), and may also go on
   the shell root; a skip link to main content;
   visible focus (prototype outline); the current nav item has `aria-current="page"`;
   colours from every palette keep text contrast >= 4.5:1 for body text and buttons
   (`theme.test.ts` computes it for each palette's ink/bg, white/green, the nav text
   on `--side`, `--sideactive` and `--sidehover`, and white hero text on `--hero1`,
   which S13-T2 places behind all hero text); no horizontal page scroll at 320px; `prefers-reduced-motion`
   respected.
5. Base components in `app.css` following the prototype: `.card`, buttons (primary,
   secondary, ghost), `.tag`, `.eyebrow`, headings, `.grid`, progress bar, list rows,
   and the `.en` English text style. Existing screens keep working and their tests pass;
   restyling individual screens comes in S13-T2 and S13-T3.
6. New Hebrew strings (section labels, More, skip link, bottom-bar label) only in the
   locale files listed, with keys starting `nav.` or `common.`/`app.` as those files
   already use. Country names use the existing `journal.country.<id>` keys; never add
   them again (`i18n/index.ts` throws on a duplicate key).

## Acceptance criteria

1. Shell tests: the sidebar renders every visible destination once with
   `aria-current` on the active one; the bottom bar renders Today, Journal, Progress,
   Dictionary and More; opening More lists the remaining destinations and the sign-out;
   sign-out still works; the skip link targets main.
2. Theme tests: the data attribute per country and fallback; contrast checks pass for
   all four palettes, including `--sideactive`, `--sidehover` and white on `--hero1`.
3. `src/smoke.test.tsx` and `src/screens/SignIn.test.tsx` pass unchanged.
4. All existing tests pass unchanged in meaning; `npm run build` passes.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test. No images copied from the
  references; illustrations are original inline SVG.
- Do not commit; the harness owns commits.
