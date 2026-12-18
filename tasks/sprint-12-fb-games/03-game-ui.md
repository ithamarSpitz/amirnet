---
id: S12-T3
stage: 2
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on:
  - S12-T1
allowed_paths:
  - src/games/GamePlayer.tsx
  - src/games/MemoryGame.tsx
  - src/games/SortGame.tsx
  - src/games/OrderGame.tsx
  - src/games/TilesGame.tsx
  - src/games/gameSave.ts
  - src/games/gameSave.test.ts
  - src/games/gamePlayer.test.tsx
  - src/locales/he/games.json
  - src/styles/app.css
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

Playable, accessible game screens for the four mechanics from S12-T1, framed as missions
on the learner's journey, with save and resume of a game in progress (DEC-35 item 01).

## Background

S12-T1 added `src/games/gameItems.ts` (`GameItem` with mechanics `memory`, `sort`,
`order`, `tiles`; `gradeGame`; first check counts) and `recordGameAnswer` in
`src/learning/attempt.ts`. Spec 06: every template has start state, instructions,
attempt, feedback, recovery, finish, exit and save; a task is not complete before
server confirmation; no rewards beyond the story. `GameShell` (`src/games/GameShell.tsx`)
is the existing pattern for a single exercise (instructions, saving, error and retry,
feedback); `src/learning/assessmentSession.ts` shows local same-day saving keyed by day.
Play (S12-T4) will render one `GamePlayer` per game task, passing the items, the
current country id (`pack.countryId`), and callbacks. The visual redesign comes later
(S13); this task needs clean, usable styling only.

## Decisions (do not reopen)

1. `GamePlayer` props: `items: GameItem[]`, `countryId`, `saveKey` (string),
   `onResult(item, result) => Promise<void>` (rejects on a store error), `onFinish()`,
   `onExit()`. It shows a mission card first: `games.mission.<mechanic>.<countryId>`
   with fallback `games.mission.<mechanic>.default` (a one- or two-sentence scene in the
   journey, e.g. sorting luggage labels at the station), and `games.howto.<mechanic>`.
   Then it plays the items in order; after each item's first check it calls `onResult`
   and shows saving / error-with-retry like GameShell; the item counts only after
   `onResult` resolves. After the last item it shows a short finish line and calls
   `onFinish`.
2. Mechanics (all usable by touch and keyboard: tap/Enter to select, tap/Enter to place;
   never drag-only; visible focus; buttons with accessible names):
   - Memory: 2N face-down cards (English lemma cards and Hebrew gloss cards, Hebrew
     rendered `lang="he" dir="rtl"`, English `lang="en" dir="ltr"`); reveal two; a match
     stays open; a mismatch turns back after the learner's next action; count mismatches;
     finished when all pairs are open.
   Render items in the order they carry; never shuffle again.
   - Sort: each card shows the word's sentence with the word highlighted; one bin per
     part of speech (bin labels from `games.pos.<pos>`); select a word, then a bin; "check" when all are placed; wrong
     ones return once for a second try (practice); then show the right bins.
   - Order: the fixed first and last words in place and the middle tiles; tap a tile to add it to the sentence line, tap a placed
     tile to return it; "check" when all are placed; one more try after a wrong first
     check; then show the correct sentence.
   - Tiles: the Hebrew gloss and part of speech as the cue, shuffled letter tiles; build
     the word; "check"; one more try; then show the word.
   Feedback after the first check says right or wrong without scores, coins or rewards.
3. Save and resume (`src/games/gameSave.ts`): the state of the current item (revealed
   pairs and mismatches, placements, tile order, try number) is saved in localStorage
   under `saveKey` with the local day, the item id and the mechanic on every move, read back on mount, and removed
   after the item's result is confirmed, on exit after finishing, and on sign-out (export
   a clear function like `clearAssessmentSessions`). A broken or other-day save is
   ignored and removed, and so is a save whose item id is not the item being shown. No free text is stored (only ids, letters of the target word,
   token indices and counters).
4. Hebrew strings only in `src/locales/he/games.json`: mission lines for
   `switzerland`, `england` and `default` per mechanic, how-to lines, bin labels, check,
   try-again, finish and error strings. Styles in `src/styles/app.css`.

## Acceptance criteria

1. Component tests per mechanic: play to a correct and a wrong first check by keyboard
   and by click; the result object passed to `onResult`; the second try does not call
   `onResult` again; correct answer shown after the last try.
2. GamePlayer tests: mission line with country fallback; saving state; a rejected
   `onResult` shows the error and retry resends the same result; finish calls
   `onFinish` once.
3. Save tests: resume after remount mid-item; other-day, broken and other-item saves
   are dropped;
   removal after confirmation; the clear function.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
