---
id: S13-T2
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S13-T1
allowed_paths:
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/styles/today.css
  - src/app/illustrations.tsx
  - src/app/illustrations.test.tsx
  - src/locales/he/today.json
  - src/App.tsx
  - src/learning/learning.test.ts
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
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

Today becomes the journal dashboard of the agreed design: a journey hero, plan progress
cards, the day's plan as numbered task rows, the illustrated guide asking how the
learner feels, and the next-goal progress ring, with all current behaviour kept
(DEC-35 item 02).

## Background

S13-T1 added the theme tokens (`src/styles/theme.css`, per-country palettes on
`data-country`), base components in `app.css` and the shell. Reference:
`/home/ubuntu/projects/amirnet-source/feedback-v10/image2.png` (desktop) and
`image5.png` (mobile), and the prototype's `home` screen (`docs/design/README.md`).
`src/screens/Today.tsx` today shows: the fatigue question (4 options) before the plan,
the plan as a list with kind, minutes, done state, remaining time, retry and error
states and the assessment entry point (start-next-day lives in DailyReport; Today must
not show `today.nextDay`, `today.test.tsx:206,260`). Its tests are in
`src/screens/today.test.tsx`.

## Decisions (do not reopen)

1. Layout (desktop two columns, mobile one column, as in the references):
   - Hero card: gradient of `--hero1`/`--hero2`, with all hero text on a `--hero1`
     scrim or on the `--hero1` end of the gradient (white on `--hero2` is about
     3.2:1 and fails), eyebrow "current journey · <country> ·
     learning day <seq>", a short title and line from `today.json`, the primary button
     "start the next task", and an original inline SVG illustration (mountains, sun, open journal)
     coloured only with theme variables, `aria-hidden`.
   - Two stat cards: minutes left in today's plan (with a progress bar of minutes done of
     planned) and tasks done of total.
   - "Today's plan" card: numbered rows (number badge, task title from
     `today.kind.<kind>`, a subtitle with the kind of activity and minutes, the done state, or a "next"
     marker on the first pending task; no per-row buttons or links). Same tasks, order
     and actions as now; the hero link opens the next task.
   - Guide card: an original inline SVG guide portrait (`src/app/illustrations.tsx`), the
     guide's question and the four fatigue buttons (same ids and effect as now). After
     a choice it shows the chosen state as now.
   - Next-goal card: a ring showing the share of the current country's requirements met
     (from the data Today already has or `evaluateGate` inputs already loaded elsewhere;
     if not available without new store calls, show tasks done of total for the day
     instead and label it so). Link to the Journal.
2. The fatigue question still comes before the plan is loaded; it is shown inside the
   guide card on the dashboard, with the hero above it. Before the answer there is no
   plan, so the hero shows only the country (no learning day, no action), and the stat,
   plan and next-goal cards appear only after the plan loads.
2a. The current country comes from a `countryId` prop on `<Today>` passed by
   `App.tsx` (the last open country, `open[open.length - 1]`). No other stage-2 task
   edits `App.tsx`; change it only for this prop.
2b. The hero action is the single action link of the screen (an `<a>`, not a
   `<button>`) and keeps today's three-way logic in `Today.tsx:212-233`: the play link
   with `today.start`, the assessment link with `today.assessment.start`, or the report
   link with `today.report`. Remove the old link so there is exactly one; the shared
   tests (`smoke.test.tsx:105`, `App.test.tsx:191`) query
   `getByRole("link", {name: today.start})`. The next-goal card's Journal link is the
   only other link; update `today.test.tsx:205` to check that `#report` is the only
   action link, ignoring `#journal` (same meaning).
2c. Markup the shared tests depend on (`smoke.test.tsx:101,128` cannot be edited):
   Today renders no `<li>` except one per task; inside each task row one element holds
   exactly "<kind> · <N> minutes" as now, and `today.test.tsx` queries are scoped to it
   where the row gained a badge, subtitle or button; the minutes stat keeps
   "`today.remaining` <N>" as one text node; the tasks stat does not use the
   `today.done` text (that text still appears exactly once per done task as now).
3. All loading, error, retry, empty and assessment states keep their
   behaviour and texts; they are restyled only.
4. Styles in `src/styles/today.css`, imported by `Today.tsx`, using only theme
   variables and base classes; no colours hard-coded except in the SVGs' neutral
   strokes. Mobile: no horizontal scroll at 320px; the hero illustration hides under
   600px.
5. New Hebrew strings only in `today.json`, with keys starting `today.`. The country
   name is `t(`journal.country.${countryId}`)` (existing keys).

## Acceptance criteria

1. Existing Today tests pass with the same meaning (update selectors only where the
   markup changed, never weaken what they check).
2. New tests: before the fatigue answer the hero shows the country only; after it the
   hero shows the country and learning day; stat cards show minutes and
   tasks; the hero link follows the play / assessment / report logic; fatigue buttons inside the
   guide card; the illustrations render with `aria-hidden`.
3. Spelling and games (operator, 2026-12-18): a new `planToday` test in
   `src/learning/learning.test.ts` plans a day that gets spelling practice or
   transfer tasks and a `senseOf`, and asserts that no game task's sense ids include a
   sense of that day's spelling tasks, while games are still planned. The rule is in
   `src/learning/planToday.ts:193-198` (`makeGameFor` excluded set); the test must fail
   if that exclusion is removed (check this locally, then restore). Change no
   production code in `src/learning/`.
4. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test. Original SVGs only.
- Do not commit; the harness owns commits.
