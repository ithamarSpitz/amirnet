---
id: S11-T2
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261219000100_spelling_errors.sql
  - src/db/spellingErrors.test.ts
  - src/db/learningDays.test.ts
  - src/db/security.test.ts
  - src/data/learningStore.ts
  - src/data/memoryStore.ts
  - src/data/memoryStore.test.ts
  - src/data/supabaseStore.ts
  - src/data/supabaseStore.test.ts
  - src/core/planner.ts
  - src/core/planner.test.ts
  - docs/GO-LIVE.md
  - src/learning/dailyReport.test.ts
  - src/learning/practiceAgain.test.ts
  - src/screens/today.test.tsx
  - src/locales/he/today.json
context:
  - architecture
  - decisions
  - docs/spec/10-privacy-storage-recovery.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Store spelling-error categories per wrong typed answer without the answer text; keep the
per-word record for only 30 days and after that only per-learning-day counts that cannot
be tied back to a word; and allow the two new spelling task kinds in plans (DEC-35 item
05).

## Background

DEC-35 item 05 asks to keep non-reconstructive error categories and progress statistics
for long-term analysis "without extending the existing retention period for original
written answers" (spec 10: answer text is deleted after 30 days). Attempts
(`supabase/migrations/20261211000200_attempts.sql`) never hold answer text, but learners
can read their own opportunities and attempts forever. After 30 days no row may hold an
opportunity id, a sense id or an order within a day: individual rows are folded into
per-learning-day counts and deleted. Per-day category counts may still be combined with
that day's plan attempts; this is accepted because categories are non-reconstructive
(DEC-35 item 05) and never hold answer letters.
Drafts (`20261213000100_drafts.sql`) show the house pattern: a clock function
`draft_now()` that tests replace, refusal from expiry, and `purge_expired_drafts()`
scheduled by the operator with pg_cron (`docs/GO-LIVE.md`). Plan task kinds are checked
in SQL (`plan_tasks_kind_check`, last set in `20261218000100_learning_days.sql`, where
`list_plan_attempts` also shows how a plan id is taken from the `task_slot_id` prefix)
and listed in `src/core/planner.ts` (`TaskKind`) and `src/data/memoryStore.ts`. The
classifier (S11-T1) runs in parallel; this task does not import it, so categories are
plain strings here.

## Decisions (do not reopen)

1. One migration, `supabase/migrations/20261219000100_spelling_errors.sql`. No role gets
   direct access to the new tables; all access goes through security definer functions.
2. Table `public.spelling_errors` (recent, per answer): `id`, `user_id` (cascade),
   `opportunity_id uuid not null unique` (references `opportunities`, cascade),
   `sense_id text not null`, `plan_id uuid not null` (the learning day), `source text not
   null` (`study`, `spell_practice` or `spell_transfer`), `aided boolean not null`,
   `categories text[] not null` (at least one, every value one of the eleven ids from
   S11-T1 decision 2, written out in the check), `typo boolean not null`,
   `created_at timestamptz not null`. No column ever holds answer text or letters.
3. Table `public.spelling_error_counts` (long term): `user_id`, `plan_id`, `source`,
   `aided`, `typo`, `category` (the eleven ids or `all`), `n int not null`; primary key
   on all but `n`. `all` counts rows; every other category counts rows containing it.
4. Clock `public.spelling_now()` (same shape as `draft_now()`, replaceable in tests).
   `created_at` is the attempt's `submitted_at` (not the time of recording); a row
   expires at `created_at + 720 hours`.
5. `record_spelling_error(p_opportunity_id uuid, p_categories text[], p_typo boolean)
   returns void`: the caller owns the opportunity; an attempt exists for it with outcome
   `incorrect`; the opportunity's evidence type is `recall`; categories are valid.
   The server fills `sense_id` (first sense id), `plan_id` (from the `task_slot_id`
   prefix, as `list_plan_attempts` does), `aided` (from the attempt) and `source` (from
   the item id: `gen:spell-practice:` -> `spell_practice`, `gen:spell-transfer:` ->
   `spell_transfer`, otherwise `study`); never from the client. A second call for the
   same opportunity does nothing. Refuse when the attempt was submitted 720 hours ago or
   more. Refuse with `not_found` when the part of `task_slot_id` before the first `:` is
   not the id of one of the caller's `daily_plans` (for example Diagnosis slots
   `diagnosis|...`).
   Errors follow the existing error-code style of the attempts migration.
6. `list_spelling_errors() returns jsonb`: `{ recent: [...], counts: [...] }`. `recent`
   holds the caller's unexpired rows (by `spelling_now()`) with `opportunityId`,
   `senseId`, `planId`, `localDay`, `source`, `aided`, `categories`, `typo`. `counts`
   holds `{ planId, source, aided, typo, category, n }` from the counts table plus any
   expired rows not yet purged, grouped the same way, so an expired row is never returned
   individually even before the purge runs. Neither list exposes an order within a day.
7. `purge_spelling_details() returns int`: in one transaction, adds every expired row to
   the counts table and deletes it; returns the number of rows folded. Not callable by
   `anon` or `authenticated` (like `purge_expired_drafts`). Add its pg_cron line (daily)
   next to the drafts one in `docs/GO-LIVE.md`.
8. Redefine `list_plan_attempts` so each item also has `opportunityId` (all other fields
   unchanged). Keep its grants.
9. Extend `plan_tasks_kind_check` and any kind validation in `start_learning_day` /
   `save_daily_plan` with `spelling_practice` and `spelling_transfer`. Add both to
   `TaskKind` and to the memory store's kind list. The planner does not create them yet
   (S11-T4); existing exhaustive switches must still compile. Add both kinds to the
   kind-label test in `today.test.tsx` and their `today.kind.*` labels to `today.json`.
   `dailyReport.test.ts` and `practiceAgain.test.ts` change only to add `opportunityId`
   to their test helpers.
10. `LearningStore` gains `recordSpellingError({ opportunityId, categories: string[],
    typo })` and `listSpellingErrors(): Promise<SpellingErrors>` with
    `SpellingErrors = { recent: SpellingErrorRow[]; counts: SpellingErrorCount[] }`,
    `SpellingErrorRow = { opportunityId: string; senseId: string; planId: string;
    localDay: string; source: "study" | "spell_practice" | "spell_transfer"; aided:
    boolean; categories: string[]; typo: boolean }` and `SpellingErrorCount = { planId:
    string; source: ...; aided: boolean; typo: boolean; category: string; n: number }`.
    `PlanAttempt` gains `opportunityId`. The memory store mirrors the SQL exactly,
    including expiry from its injected clock, folding on read, a purge method for tests,
    and refusals with the same `StoreError` codes; the Supabase store calls the functions
    and maps errors like its other calls.

## Acceptance criteria

1. SQL tests (`src/db/spellingErrors.test.ts`, in-process harness): record and list with
   the server-filled fields (each source, aided from the attempt, plan id); idempotent
   second call; refusals for another user's opportunity, a correct attempt, a
   comprehension opportunity, a missing attempt, an invalid category, an empty list, a
   slot without a plan prefix, and an attempt submitted 720 hours ago; a row recorded
   late still expires 720 hours after the attempt; after 720 hours a row appears only inside `counts` (with
   `all` and per-category counts) before any purge; the purge folds and deletes rows,
   returns its count, merges into existing counts, and is refused for authenticated
   users; no function returns an expired row's opportunity or sense; `list_plan_attempts`
   returns `opportunityId`; plans accept the two new kinds. Add the new functions and
   tables to `security.test.ts` checks.
2. Memory store tests for the same behaviour through the store interface, and Supabase
   store tests for the calls and error mapping.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Do not edit earlier migrations. No Hebrew. Never weaken a test.
- Do not commit; the harness owns commits. The operator applies the migration.
