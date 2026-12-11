---
id: S07-T5
stage: 2
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S07-T3
allowed_paths:
  - src/sim/simStore.ts
  - src/sim/memorySimStore.ts
  - src/sim/supabaseSimStore.ts
  - src/sim/simStore.test.ts
  - src/data/learningStore.ts
  - src/data/supabaseStore.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

One `SimStore` port gives the app the simulation vault, with a memory implementation
that behaves exactly like the database and a Supabase implementation.

## Background

S07-T3 added the tables and functions in
`supabase/migrations/20261214000100_simulations.sql`. `src/drafts/draftStore.ts`,
`memoryDraftStore.ts`, `supabaseDraftStore.ts` and `draftStore.test.ts` (S06-T2) are
the pattern to follow: a port, a memory store with an injectable clock, a Supabase
store over the small `DbClient` type in `src/data/supabaseStore.ts`, and shared
contract tests. Errors are `StoreError` with a `StoreErrorCode` from
`src/data/learningStore.ts`; `mapError` in `supabaseStore.ts` maps a database error
whose message equals a code.

## Decisions (do not reopen)

0. New files: `src/sim/simStore.ts`, `src/sim/memorySimStore.ts`,
   `src/sim/supabaseSimStore.ts`, `src/sim/simStore.test.ts`.
1. `StoreErrorCode` gains `active_exists`, `out_of_order`, `exposed`,
   `section_closed` and `not_active`, and `mapError`'s code list includes them.
2. Port (`simStore.ts`), dates as `Date`:
   - types `SimMode`, `SimSessionRow { id, mode, profileId, profileVersion,
     bankVersion, algorithm, startedAt, finishedAt, status, pausedAt,
     disqualified: string[] }`, `SimSectionRow { position, sectionId, sectionType,
     level, minutes, openedAt, deadlineAt, closedAt, closeReason }`, `SimAnswerRow {
     position, questionId, choice, outcome, flagged, savedAt }`, and `SimSessionFull =
     SimSessionRow & { sections: SimSectionRow[]; answers: SimAnswerRow[] }`;
   - `interface SimStore { serverNow(); start(input); openSection(input) → { openedAt,
     deadlineAt }; saveAnswer(input) → { savedAt }; closeSection(id, position) →
     "answered" | "expired"; pause(id); resume(id); disqualify(id, reason);
     finish(id, abandon); getActive() → SimSessionFull | null; listSessions() →
     SimSessionFull[] (newest first); exposedSectionIds() → Set<string> }`.
3. `createMemorySimStore({ now: () => Date })` implements every rule of S07-T3
   Decision 3 (same errors, same check order, deadline from the clock, pause and
   resume remaining time, exposure set, one active session). It is for demo mode and
   tests, single user.
4. `createSupabaseSimStore(client)` calls the RPCs by name with `p_` arguments, reads
   the four tables with `select` (RLS limits rows to the caller), and maps rows and
   errors; `serverNow` uses the same RPC as the learning store.
5. `simStore.test.ts` runs one contract suite against the memory store and against the
   Supabase store over a PGlite-backed fake client, following `draftStore.test.ts`.
6. Brief-check answers:
   - S07-T3 is merged before this task starts (stage 2); copy the return shapes from its migration (`close_section` returns text). Where S07-T3 differs from this brief, the migration wins; the memory store copies it exactly.
   - The contract suite does not compare `serverNow` with the replaced clock for the PGlite store; check it for the memory store only.
   - `createMemorySimStore({ now, state? })`; export `createMemorySimState()` so two store instances can share one state (the refresh test).
   - `start` returns `{ id, startedAt }`. `mode`, `status`, `closeReason` and `outcome` are literal unions. `SimSessionRow` also has `pausedRemainingMs: number | null`.
   - The test may import the PGlite test harness (DEC-26) read-only; the PGlite start delay is fine.
   - `supabaseSimStore.ts` keeps private row helpers, as `supabaseDraftStore.ts` does; do not export them from `supabaseStore.ts`.

## Acceptance criteria

1. The contract suite passes for both stores: start, open, answer, close, finish;
   answer at the deadline → `section_closed`; out-of-order open; exposed section;
   active exists; pause and resume keep remaining time; readiness pause disqualifies;
   `getActive` after a fresh store instance over the same database returns the same
   deadline (a refresh does not reset time).
2. `mapError` maps each new message to its code.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
