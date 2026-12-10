---
id: S03-T7
stage: 2
model_class: hard_worker
timeout_minutes: 45
review: true
allow_protected: false
depends_on:
  - S03-T1
  - S03-T4
allowed_paths:
  - src/games/GameShell.tsx
  - src/games/templates.tsx
  - src/games/games.test.tsx
  - src/locales/he/games.json
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
  - docs/spec/07-screens-and-ui-states.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A `GameShell` runs any exercise through instructions, answer, optional confidence
question, saving, feedback and finish, using four template views (Suitcase, Café,
Archive, Word Factory), and reports the result only once the caller confirms it was
saved.

## Background

`docs/spec/06-game-world.md`: every template has a start state, instructions, attempt,
feedback, recovery, finish, exit and save; a task is not complete before server
confirmation; no reward beyond the story. `docs/spec/07-screens-and-ui-states.md` (Game
and Mastery rows): instructions, gameplay, exit, feedback, hint; confidence before the
solution is shown (knew / hesitated / guessed); WCAG 2.2 AA (keyboard, labels, focus,
no meaning by colour alone). DEC-03 in `docs/decisions.md`: Hebrew UI text only in
`src/locales/he/**`; English exercise text is shown with `lang="en" dir="ltr"`. S03-T1
added `Exercise`, `Response` (`src/content/exercise.ts`) and `grade`
(`src/core/grading.ts`); S03-T4 made `t()` load every locale file automatically. All
read only here.

## Decisions (do not reopen)

1. `src/games/templates.tsx` exports one view per template, each `({ exercise, disabled,
   onAnswer, glossFor }) => JSX`: **Suitcase** (match: English words and Hebrew glosses
   from `glossFor(senseId)`, pair by selecting one of each, shuffling not required),
   **Café** (choice: prompt and options as buttons), **Archive** (choice with the
   passage shown above the question), **WordFactory** (typed: one text input with a
   label and submit). Each calls `onAnswer(response: Response)` once.
2. `src/games/GameShell.tsx` exports `GameShell(props: { exercise: Exercise;
   askConfidence: boolean; glossFor(senseId: string): string; explanations: string[] |
   null; onResult(r: { response: Response; outcome: "correct" | "incorrect"; confidence:
   Confidence | null; aided: boolean }): Promise<void>; onFinish(): void; onExit(): void
   })`. It picks the view by `exercise.template`.
3. Flow: instructions (a start button) → answer → if `askConfidence`, the confidence
   question (knew / hesitated / guessed) before any feedback → saving (shows a saving
   message, calls `onResult`) → feedback when `onResult` resolves: correct or incorrect
   in words (not colour alone), the explanation for the chosen option when
   `explanations` is given, and for Archive the evidence span highlighted with `<mark>`
   → a continue button calls `onFinish`. If `onResult` rejects, show an error with a
   retry button that calls `onResult` again with the same result (no re-grade).
4. A hint button shows the gloss of the first sense and sets `aided: true`. An exit
   button is always available and calls `onExit`. All UI strings come from `t()` with
   keys in `src/locales/he/games.json` (`games.*`).

## Acceptance criteria

1. `src/games/games.test.tsx` (jsdom, English fixture exercises inline): a Café exercise
   answered correctly with `askConfidence` true shows the confidence question before
   feedback, and `onResult` receives `outcome: "correct"` and the chosen confidence.
2. Feedback does not appear until `onResult` resolves; when it rejects, the retry button
   calls it again with an identical argument and then shows feedback.
3. Suitcase completes a match by keyboard-reachable buttons and grades a swapped pair
   `incorrect`; Word Factory submits typed text and Archive marks the evidence span after
   answering.
4. Using the hint makes `aided` true; exit calls `onExit` from the instructions and the
   answer step.
5. English exercise text renders inside `[lang="en"][dir="ltr"]`; no `.tsx` file contains
   Hebrew characters.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No scores, coins or rewards. No timers. No new dependencies; Hebrew only in
  `src/locales/he/games.json`.
- Do not commit; the harness owns commits.
