---
id: S01-T6
stage: 4
model_class: hard_worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S01-T4
  - S01-T5
allowed_paths:
  - src/core/mastery.ts
  - src/core/mastery.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
  - docs/spec/A-findings-acceptance-decisions.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`evaluateSense(events, now)` in `src/core/mastery.ts` returns one sense's mastery state
from its evidence history, enforcing independent initial evidence and the ≥24 h / ≥72 h
delayed checks, so the country gate can rely on `everVerifiedValid`.

## Background

`docs/spec/05-algorithms.md` §5.1 defines the evidence model and states (Unseen →
Exposed/Learning → InitialEvidence → DelayedDue → Verified; Verified → Relearning on a
verified recall failure). Candidate parameters (E) adopted for v1: per sense, a
successful independent recall and a comprehension in separate item families; then two
delayed checks on different days, the first ≥24 h after the later of the two valid
initial evidences, the second ≥72 h after the first valid delayed check. A reported
guess, an aided attempt (hint, dictionary, translation, transcript that revealed the
target) or an item later withdrawn is not verifying evidence. Undecided outcomes do not
change state. Q03 (§5.2) needs `ever_verified_valid`: a sense verified once stays
ever-verified even if forgotten later, but evidence from a withdrawn item does not count.
Finding A21 requires memory timing by attempt submission time and a canonical order, not
the order decisions arrive. Time helpers come from the time module of S01-T4; outcome and
confidence types in `src/core/fsrs.ts` (S01-T5).

## Decisions (do not reopen)

1. Export `type EvidenceType = "recall" | "comprehension"` and
   `type EvidenceEvent = { id: string; senseId: string; phase: "initial" | "delayed";
   evidenceType: EvidenceType; outcome: AttemptOutcome; confidence: Confidence | null;
   aided: boolean; itemFamilyId: string; itemValid: boolean; submittedAt: Date }`.
2. Export `type SenseState = "unseen" | "learning" | "initial_evidence" |
   "delayed_due" | "verified" | "relearning"` and
   `evaluateSense(events: EvidenceEvent[], now: Date): { state: SenseState;
   everVerifiedValid: boolean; nextCheckEarliest: Date | null }`.
3. Processing: drop events with `itemValid === false`; sort the rest by `submittedAt`,
   then `id` (input order never matters). An event is **valid evidence** when `outcome
   === "correct"`, `confidence !== "guessed"` and `aided === false`. It is a **failure**
   when `outcome === "incorrect"`, or `outcome === "correct"` with `confidence ===
   "guessed"`, in which case it is not aided. All other outcomes and aided attempts
   are ignored for state.
4. Cycle rule. Initial phase completes when valid `initial` evidence exists of type
   `recall` and of type `comprehension` with different `itemFamilyId`; `t0` = the later
   of the two. Delayed check 1 = the first valid `delayed` event with `submittedAt >=
   t0 + 24h` and a family not used in this cycle; delayed events before that are ignored.
   Delayed check 2 = the first valid `delayed` event with `submittedAt >= d1 + 72h`, an
   unused family and a different `localDay` from d1. When d2 exists the sense is
   verified and `everVerifiedValid` becomes true for good.
5. A failure before verification resets the current cycle (state `learning`). A failure
   after verification sets `relearning` and starts a new cycle; `everVerifiedValid`
   stays true. A new full cycle returns the state to `verified`.
6. Reported state when the cycle is incomplete: `unseen` with no usable events;
   `learning` (or `relearning` after a past verification) before initial completion;
   `initial_evidence` when initial is complete and `now < t0 + 24h`; `delayed_due`
   otherwise. `nextCheckEarliest` is `t0 + 24h` while waiting for d1, `d1 + 72h` while
   waiting for d2, else `null`. Use `isAtLeastHoursAfter` and `localDay` from the
   S01-T4 time module (read only).
7. Input contract: callers pass the events of exactly one sense; do not filter or
   reject by `senseId`. Events with `submittedAt > now` are ignored (filtered out
   before processing), so the result describes the state as of `now`.
8. Initial pairing is greedy in canonical order: walk the sorted valid `initial` events;
   the first one fixes its type and family; the initial phase completes at the first
   later valid `initial` event of the other type with a different family. Those two
   families are the cycle's used families.
9. S01-T4 and S01-T5 are merged before this task starts (`depends_on`); import from
   their modules, do not recreate them.

## Acceptance criteria

1. `src/core/mastery.test.ts`: initial evidence Sunday 2026-12-27 09:00 and 17:00 Israel
   time and a valid delayed check Monday 09:01 leave the state `delayed_due` (the check
   is too early); a check at Monday 17:00 counts as d1.
2. A full cycle (initial, d1 at +24 h, d2 at +72 h after d1, distinct families) gives
   `verified` and `everVerifiedValid: true`; the same events in reversed input order give
   the same result.
3. A correct answer with confidence `guessed`, an aided correct answer, and evidence from
   an item with `itemValid: false` never complete any step; the guessed one resets an
   incomplete cycle.
4. A failure after verification gives `relearning` with `everVerifiedValid` still
   true; if the only verifying evidence came from an item later marked invalid,
   `everVerifiedValid` is false.
5. `pending`, `uncertain`, `invalid_item` and `assisted` outcomes leave the result
   identical to the same history without them.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Pure module: no ambient clock reads, no I/O; no new dependencies; no Hebrew characters.
- Do not commit; the harness owns commits.
