---
id: S01-T7
stage: 5
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S01-T6
allowed_paths:
  - src/core/gate.ts
  - src/core/gate.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`src/core/gate.ts` decides whether a country may unlock under the Q03 rule and keeps an
append-only unlock log that never re-locks a country.

## Background

`docs/spec/05-algorithms.md` §5.2 (client decision Q03): a country unlocks only when every
mandatory unit is checked — every word sense ever verified validly (not necessarily
verified right now), plus the stage's grammar, skills and story tasks. Forgetting after
verification does not block; a sense that never completed the checks blocks. Unlock
history is append-only; achievements already unlocked are never re-locked, even if
evidence is later withdrawn. No temporary unlock, no skipping. When waiting is required,
the UI shows what is missing and the check date. `evaluateSense` in
`src/core/mastery.ts` (S01-T6) returns `{ state, everVerifiedValid, nextCheckEarliest }`.

## Decisions (do not reopen)

1. Export `type UnlockEntry = { countryId: string; unlockedAt: Date }`.
2. Export `evaluateGate(input: { countryId: string; mandatorySenseIds: string[];
   senseResults: Record<string, { everVerifiedValid: boolean; nextCheckEarliest: Date |
   null }>; conditions: { grammar: boolean; skills: boolean; story: boolean };
   unlockLog: UnlockEntry[] }): { alreadyUnlocked: boolean; eligible: boolean; missing:
   { unit: string; reason: "no_evidence" | "not_verified" | "grammar" | "skills" |
   "story"; nextCheckEarliest: Date | null }[] }`.
3. A mandatory sense missing from `senseResults` is `no_evidence`; one with
   `everVerifiedValid: false` is `not_verified` with its `nextCheckEarliest`. Each false
   condition adds one entry with `unit` equal to the condition name.
4. `alreadyUnlocked` is true when the log has an entry for `countryId`; then `eligible`
   is true regardless of current evidence (never re-lock), and `missing` is still
   computed for display.
5. Otherwise `eligible` is true only when `missing` is empty. An empty
   `mandatorySenseIds` list is allowed only with all conditions true.
6. Export `appendUnlock(log: UnlockEntry[], countryId: string, at: Date): UnlockEntry[]`
   returning a new array; if the country is already present it returns the input
   unchanged (idempotent); it never removes or edits entries.

## Acceptance criteria

1. `src/core/gate.test.ts`: all senses ever-verified and all conditions true → eligible;
   one sense never verified → not eligible with that sense listed as `not_verified` and
   its `nextCheckEarliest`.
2. A sense ever-verified but currently forgotten (state irrelevant, `everVerifiedValid:
   true`) does not block.
3. With the country in the unlock log and a sense now `not_verified` (evidence
   withdrawn), `alreadyUnlocked` and `eligible` are both true.
4. A false `story` condition blocks with a `story` entry; a missing sense id gives
   `no_evidence`.
5. `appendUnlock` twice for the same country returns a log with one entry, and the input
   array is never mutated.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Pure module: no ambient clock reads, no I/O; no new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
