---
id: S02-T1
stage: 1
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - package.json
  - package-lock.json
  - src/db/testing/supabase-stub.sql
  - src/db/testing/harness.ts
  - src/db/testing/harness.test.ts
context:
  - architecture
  - decisions
environment: null
verification:
  - npm ci --no-audit --no-fund
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`createTestDb()` in `src/db/testing/harness.ts` gives every later database test an
in-process Postgres with Supabase's `auth` basics and all migrations applied, plus
helpers to run SQL as a signed-in learner, as `anon` or as the admin.

## Background

DEC-26 in `docs/decisions.md`: SQL lives in `supabase/migrations/` and is tested in
PGlite (Postgres compiled to WASM) with no Docker, account or network. DEC-27: tables
are read-only for the learner under RLS and every write goes through a `security
definer` function. Real Supabase grants `anon`, `authenticated` and `service_role` all
privileges on new objects in `public` by default, so migrations must revoke them
explicitly; the stub copies those defaults so tests catch a missing revoke. A spike on
this VM confirmed PGlite 0.6.3 supports `create role`, `set role`, RLS policies and
`security definer` functions. `pg_cron` is not available in PGlite. Sprint 2 tasks in
stage 2 each add one migration file and one test file that use this harness.

## Decisions (do not reopen)

1. Add the dev dependency `@electric-sql/pglite` at exactly `0.6.3` with `npm install`,
   so `package-lock.json` is updated. No other dependency or script changes.
2. `src/db/testing/supabase-stub.sql` creates: schema `auth`; table `auth.users (id uuid
   primary key default gen_random_uuid(), email text not null unique)`; roles `anon` and
   `authenticated` (`nologin`) and `service_role` (`nologin bypassrls`); function
   `auth.uid() returns uuid` that returns `nullif(current_setting('request.jwt.claim.sub',
   true), '')::uuid`; `usage` on schemas `public` and `auth` for the three roles; and
   Supabase's defaults: `alter default privileges in schema public grant all on tables,
   sequences and functions to anon, authenticated, service_role`.
3. `harness.ts` exports `createTestDb(options?: { migrationsDir?: string }):
   Promise<TestDb>`. It starts an in-memory PGlite, runs the stub, then runs every
   `*.sql` file in `migrationsDir` (default: `supabase/migrations` under
   `process.cwd()`) in filename order, one `exec` per file. A missing directory means no
   migrations. A failing file rejects with an error whose message contains its filename.
4. `TestDb` = `{ db: PGlite; createUser(email: string): Promise<string>; asUser<T>(userId:
   string, sql: string, params?: unknown[]): Promise<T[]>; asAnon<T>(sql: string,
   params?: unknown[]): Promise<T[]>; asAdmin<T>(sql: string, params?: unknown[]):
   Promise<T[]>; close(): Promise<void> }`. `createUser` inserts into `auth.users` and
   returns the id. `asUser` runs the query as role `authenticated` with
   `request.jwt.claim.sub` set to the id; `asAnon` as role `anon` with no user;
   `asAdmin` as the PGlite superuser. Each returns the result rows.
5. Role and user setting never leak into the next call, also after the query throws
   (for example: run each call in its own transaction with `set local`).

## Acceptance criteria

1. `src/db/testing/harness.test.ts` uses a temporary migrations directory (created
   with `fs.mkdtemp` under `os.tmpdir()`) holding one fixture migration: a table with
   RLS, an owner-only select policy, revoked direct writes and one `security definer`
   insert function.
2. Two users who each insert through the function see only their own row; `asAnon`
   selecting from the table is rejected with a permission error.
3. A table created by a migration without any revoke is selectable by `anon`, proving
   the stub copies Supabase's default grants.
4. A fixture migration with a syntax error makes `createTestDb` reject with its filename
   in the message.
5. After an `asUser` call that throws, `asAdmin("select current_user")` returns the
   superuser and `auth.uid()` is null; `createTestDb` given a directory that does not
   exist succeeds with only the stub applied.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Tests make no network calls. No Hebrew characters. No AI or paid dependency.
- Do not commit; the harness owns commits.
