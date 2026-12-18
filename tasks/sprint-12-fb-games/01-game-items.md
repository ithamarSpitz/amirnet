---
id: S12-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/games/gameItems.ts
  - src/games/gameItems.test.ts
  - src/learning/generatedItems.ts
  - src/learning/generatedItems.test.ts
  - src/learning/attempt.ts
  - src/learning/gameAttempt.test.ts
context:
  - architecture
  - decisions
  - docs/spec/06-game-world.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Pure game items for four real game mechanics (memory, word-class sort, sentence builder,
letter tiles), built at run time from sense data, with their own grading and a way to
record a game result as a practice attempt (DEC-35 item 01).

## Background

DEC-35 item 01: every daily plan needs varied, creative games (memory, matching,
sorting, missions) for vocabulary and grammar, in the journey theme, not multiple choice
with decoration. Spec 06 (game world) lists templates and rules: recognition never
grants recall; every template has start, instructions, attempt, feedback, recovery,
finish, exit and save. Senses (`GenSense` in `src/learning/generatedItems.ts`, plus
`example` in `ClozeSense`) have `lemma`, `pos` (noun, verb, adjective, adverb, rarely
others), a Hebrew `gloss` and an original English `example` sentence (5-15 words). The
packs hold almost no grammar items, so grammar games use word order (sentences) and word
classes (parts of speech). Several modules branch on `Exercise.kind`; game items are
therefore a separate type and never join the `Exercise` union. `recordAnswer`
(`src/learning/attempt.ts`) shows how an opportunity is allocated and an attempt
submitted; `attemptSeed`/`src/games/shuffle.ts` give deterministic shuffles.

## Decisions (do not reopen)

1. New module `src/games/gameItems.ts`, pure and deterministic (seeded shuffles only).
   Items carry their seeded display order; the UI never shuffles again. `GameItem` is a
   union on `mechanic`:
   - `memory`: `pairs: { senseId, english: lemma, hebrew: gloss }[]` (4-6 pairs) and
     `cards: { senseId, side: "en" | "he" }[]` in seeded order; skill `vocabulary`.
   - `sort`: `words: { senseId, english, pos, sentence }[]` (6-8, in seeded order), where
     `sentence` is the sense's example and the word appears in it (use the existing
     `blankSentence(example, lemma) !== null` test); `bins` = the distinct parts of
     speech among them, limited to noun, verb, adjective, adverb (other parts of speech
     never used); at least 2 bins. A lemma that appears with another part of speech among
     the given senses is skipped (ambiguous). Skill `grammar` (word classes).
   - `order`: one sentence, the sense's example of 6-12 words with no comma: `answer` =
     the original tokens (split on spaces, punctuation kept on its word); the first and
     the last token are `fixed` (shown in place, not shuffled); `tokens` = the middle
     tokens in a seeded order that differs from the original middle order whenever it has
     2 or more distinct tokens. Skill `grammar` (word order).
   - `tiles`: one word: `letters` = the lemma's letters shuffled (never in the original
     order when the lemma has 2 or more distinct letters), cue = gloss and pos; skill
     `vocabulary`.
   Each item has `id` `gen:game:<mechanic>:<senseIds joined by +>`, version 1,
   `familyId` `<first senseId>-gen-game`, `senseIds`, evidence type `comprehension`.
2. Builders: `genMemory(senses, seed)`, `genSort(senses, seed)`, `genOrder(sense,
   seed)`, `genTiles(sense, seed)`; input type `ClozeSense` (with `example`). Every
   builder takes at most one sense per lemma and per gloss (case-insensitive), skips a
   blank gloss, and returns null when the data does not allow the item (too few senses
   left, too few bins, sentence length or comma rule, multi-word lemma for tiles).
3. Results and grading (`gradeGame`): every mechanic reports a result object, never
   free text:
   - memory: `{ mismatches }`; correct when mismatches <= number of pairs.
   - sort: `{ placements: Record<senseId, pos> }` at the first check; correct when all
     are right.
   - order: `{ tokens: string[] }` (the middle tokens as placed) at the first check;
     correct when fixed first + tokens + fixed last equals `answer`.
   - tiles: `{ letters: string[] }` at the first check; correct when they spell the
     lemma.
   Only the first check counts; later tries are practice inside the game.
4. `recordGameAnswer(store, { taskId, attemptOrdinal, item, result, operationId })` in
   `attempt.ts`: like `recordAnswer` (same opportunity reuse and retry safety), with
   phase `practice`, evidence type `comprehension`, aided false, confidence null, outcome
   from `gradeGame`. It never calls the spelling classifier. `recordAnswer` is unchanged.
5. Extend `GEN_FAMILY` with `game`, so game families never count as seen for delayed
   checks.

## Acceptance criteria

1. Builder tests per mechanic: fields, ids, families, null cases, bins limited to the
   four classes, ambiguous lemmas skipped from sort, one sense per lemma and gloss, order
   rejects commas and keeps first/last fixed, middle and tiles never in original order,
   same seed same output.
2. `gradeGame` tests per mechanic, including the memory threshold and that only the
   first check is graded.
3. `recordGameAnswer` tests: phase, evidence type, outcome, retry with the same
   operation id reuses the opportunity; the spelling store method is never called.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- No Hebrew in code; glosses come from pack data at run time. Never weaken a test.
- Do not commit; the harness owns commits.
