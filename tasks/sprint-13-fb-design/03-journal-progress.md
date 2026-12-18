---
id: S13-T3
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S13-T1
allowed_paths:
  - src/screens/Journal.tsx
  - src/screens/Journal.test.tsx
  - src/screens/Progress.tsx
  - src/screens/Progress.test.tsx
  - src/screens/DailyReport.tsx
  - src/screens/DailyReport.test.tsx
  - src/styles/journal.css
  - src/locales/he/journal.json
  - src/locales/he/progress.json
  - src/locales/he/report.json
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
  - docs/spec/07-screens-and-ui-states.md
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

The Journal, Progress and daily report screens get the journal look: a paper journal
page with a bookmark ribbon and the route of chapters, requirement progress bars, and
progress displays, with all current behaviour kept (DEC-35 item 02).

## Background

S13-T1 added theme tokens, base components and the shell. Reference:
`/home/ubuntu/projects/amirnet-source/feedback-v10/image4.png` (journal and journey:
chapter route with done, current and locked countries; "conditions to pass" panel with
progress bars) and the prototype's `journey`/`country`/`report` screens
(`docs/design/README.md`; the prototype CSS `.journal-page` rules). `Journal.tsx` shows
open countries, gate status (`evaluateGate`, missing requirements) and the next check; `Progress.tsx` shows cumulative progress, score trend, recurring errors and
spelling patterns; `DailyReport.tsx` shows the day's report.

## Decisions (do not reopen)

1. Journal: a `.journal-page` card (paper background `--paper`, ribbon in `--accent`)
   with an `h2` "my chapters" (the screen's `h1` stays `journal.title`, which
   `smoke.test.tsx:145` needs), and a vertical route: each country on the route as a
   card — done (`journal.status.open`, no button), current (highlighted, a "continue"
   link to `#today`), locked (lock icon, the unlock rule text). The route stays an
   `<ol>` of `<li data-testid="country-<id>" data-state=...>` (`App.test.tsx:447-455`,
   `smoke.test.tsx:140`). Beside it (below on mobile) a "conditions to pass" card:
   `evaluateGate` returns only `missing[]` and `eligible` (`gate.ts:17-40`), so it shows
   one progress bar for words (verified = mandatory senses minus missing ones, out of
   the mandatory count, with an accessible value), and grammar, skills and story as met
   / not met rows, plus a note that passing needs every requirement. Render this card
   only when the active country has a pack (the same `isActive && hasPack` condition
   as `Journal.tsx:126`); without a pack the "content not ready" state stays as now
   (`Journal.test.tsx:101-107`, `App.test.tsx:427-456`). Verified words = mandatory
   count minus the `missing` entries with reason `no_evidence` or `not_verified`; a
   grammar, skills or story row reads "not met" only when `missing` has that unit. Keep the
   `missing-*` and `next-check-*` test ids and the missing lemmas inside
   `country-<active>` (`Journal.test.tsx:64-70`). There are no saved journal pages and
   no re-read route; do not add them.
1a. `Journal.tsx` renders a `<section>`, not its own `<main>` (the shell owns the one
   `<main>` and the skip-link target).
2. Progress and the daily report: the same data, restyled with cards, stat tiles,
   progress bars and simple accessible charts (each stat's label and value stay in one
   text node, e.g. "`progress.completedDays`: 1" as `Progress.test.tsx:119` reads it) (bars or a sparkline drawn in SVG with a
   text equivalent; no chart library). Long-term mastery and same-day results stay
   visibly separate.
3. Styles in `src/styles/journal.css`, imported by these screens, using theme variables
   and base classes only. No horizontal scroll at 320px.
4. New Hebrew strings only in the listed locale files, with keys starting `journal.`,
   `progress.` or `report.` matching the file. Do not rename the `journal.country.*`
   keys (other screens use them).

## Acceptance criteria

1. Existing tests pass with the same meaning (selectors updated only where markup
   changed).
2. New tests: route cards for done, current and locked countries; the words bar with
   an accessible value and met / not met rows for the other requirements; charts have a
   text equivalent; no nested `<main>`.
3. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
