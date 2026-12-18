---
id: S13-T4
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S13-T1
allowed_paths:
  - src/styles/screens.css
  - src/games/GameShell.tsx
  - src/games/templates.tsx
  - src/games/games.test.tsx
  - src/games/GamePlayer.tsx
  - src/games/MemoryGame.tsx
  - src/games/SortGame.tsx
  - src/games/OrderGame.tsx
  - src/games/TilesGame.tsx
  - src/games/gamePlayer.test.tsx
  - src/screens/Play.tsx
  - src/screens/Play.test.tsx
  - src/screens/DayAssessment.tsx
  - src/screens/DayAssessment.test.tsx
  - src/screens/Diagnosis.tsx
  - src/screens/Diagnosis.test.tsx
  - src/screens/Dictionary.tsx
  - src/screens/Notebook.tsx
  - src/screens/reference.test.tsx
  - src/screens/SignIn.tsx
  - src/screens/SignIn.test.tsx
  - src/screens/SignUp.tsx
  - src/screens/signup.test.tsx
  - src/screens/Setup.tsx
  - src/screens/Readiness.tsx
  - src/screens/readiness.test.tsx
  - src/screens/Simulation.tsx
  - src/screens/simulation.test.tsx
  - src/screens/Writing.tsx
  - src/screens/writing.test.tsx
  - src/locales/he/games.json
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

Every learning and utility screen uses the journal design consistently: task and game
screens as journal scenes with clear cards, choice tiles, feedback panels and progress,
and the remaining screens in the same cards and controls (DEC-35 item 02).

## Background

S13-T1 added theme tokens, base components (`app.css`) and the shell. Reference: the
prototype's `word`, `game`, `mastery`, `grammar`, `reading`, `restatement`, `writing`,
`dictionary`, `notebook`, `exam`, `settings` and `onboarding` screens
(`docs/design/README.md`, `docs/design/prototype-v03.css`) and the colours in
`/home/ubuntu/projects/amirnet-source/feedback-v10/image2.png`. These screens are
functional but use plain markup.

## Decisions (do not reopen)

1. Task and game screens (Play, GameShell templates, GamePlayer and the four games,
   DayAssessment, Diagnosis): a scene card with an eyebrow (country and station or
   task kind), the English content in the `.en` style (LTR, Georgia), answer options as
   large tappable tiles (min 44px) that stay `<ul><li><button>` with classes `options`
   / `option` (`smoke.test.tsx:88-89` clicks the first `listitem`'s button and cannot
   be edited), a progress indicator (item n of m: one new key `games.progress` with
   `{n}` and `{m}` in `src/locales/he/games.json` for Play and the games;
   DayAssessment and Diagnosis reuse `assessment.of` / `diagnosis.of`). Play,
   GameShell and GamePlayer render no `<li>` other than the answer options; the
   progress indicator and any mission strip use `div`/`p`/`span`. The eyebrow's
   country name is `t(`journal.country.${id}`)` (existing keys), and feedback
   panels in the prototype's style (correct / incorrect / explanation), all coloured
   from theme variables. Game cards (memory cards, sort bins, word and letter tiles)
   get journey styling (luggage-label cards, stamped bins) using CSS only.
2. Dictionary, Notebook, SignIn, SignUp, Setup, Readiness, Simulation and Writing: base
   cards, form controls and buttons from `app.css`; no change in behaviour or text.
3. Markup changes are limited to wrappers and class names; behaviour, focus order,
   accessible names and texts stay. All styles in `src/styles/screens.css` (imported by
   the screens that use it), theme variables only; no horizontal scroll at 320px;
   `prefers-reduced-motion` turns off card flips and transitions. S13-T1 removed the
   old game block from `app.css`; all game styles live in `screens.css`.
4. `Readiness.tsx` renders a `<section>`, not its own `<main>` (the shell owns the one
   `<main>`).

## Acceptance criteria

1. All existing tests pass with the same meaning (selectors updated only where markup
   changed).
2. New tests: options render as buttons with accessible names and a 44px minimum size
   class; the progress indicator text in Play and DayAssessment.
3. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- The only new Hebrew string in this task is `games.progress` in `games.json`; reuse
  existing keys otherwise. Never weaken a test.
- Do not commit; the harness owns commits.
