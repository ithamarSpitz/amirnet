---
id: S04-T2
stage: 2
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on:
  - S04-T1
allowed_paths:
  - scripts/check-migrations.ts
  - scripts/check-migrations.test.ts
  - package.json
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:migrations
  - npm run check:hebrew
---

# Goal

`npm run check:migrations` catches the migration mistakes that would be dangerous to
push to the real Supabase project: bad ordering, a table without row level security, or
a `security definer` function without a fixed `search_path`.

## Background

DEC-26 and DEC-27 in `docs/decisions.md`: SQL lives in `supabase/migrations/` in the
Supabase CLI layout and is pushed later with `supabase db push`; every table has RLS and
is select-only for users; all writes go through `security definer` RPCs with
`set search_path = public, pg_temp`. The PGlite tests in `src/db/` already apply every
migration in order; this check is a fast static guard run before any push. S04-T1 added
`check:dist` to `package.json`.

## Decisions (do not reopen)

0. New files: `scripts/check-migrations.ts` and `scripts/check-migrations.test.ts`.
1. `scripts/check-migrations.ts` exports `checkMigrations(dir: string): string[]` (an
   empty list means pass) and, run directly, checks
   `supabase/migrations`, prints each problem and exits 1 if any, else prints
   `check:migrations OK`. Node built-ins only.
   A missing directory or one with no `.sql` files is a problem (`no migrations
   found`). Only `.sql` files directly in `dir` are checked; subdirectories and
   other files are ignored.
2. Rules, each reported with the file name: every file matches
   `^\d{14}_[a-z0-9_]+\.sql$`; version prefixes are unique (string order is apply
   order); every `create table [if not exists] <name>` has a matching
   `alter table <name> enable row level security` in the same file (case-insensitive,
   optional `public.` prefix); every function declared `security definer` contains
   `set search_path` in its header before the body; no `drop table`, `truncate` or
   `drop schema` statement in any migration.
3. Matching is done on the SQL with `--` line comments and `/* */` block comments
   removed. String literals and dollar-quoted bodies need no special parsing beyond
   that.
4. `package.json` gets `"check:migrations": "node scripts/check-migrations.ts"` and
   nothing else.

## Acceptance criteria

1. `scripts/check-migrations.test.ts` uses temp-dir fixtures: a valid pair of files
   passes; a file named `1_init.sql` fails; two files with the same version fail.
2. A `create table public.t` without `enable row level security` fails; with it, passes.
3. A `security definer` function without `set search_path` fails; a commented-out
   `drop table` passes and a real one fails.
4. `npm run check:migrations` passes on the real `supabase/migrations/`.
5. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:migrations` and
   `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths` (for example a real migration fails the check), stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network, no Supabase CLI calls, no new dependencies, no Hebrew in these files.
- Do not commit; the harness owns commits.
