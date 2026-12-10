# Architecture

## Goal and users

AmirNet ("Journal Around the World") is an exam-preparation web app open to anyone who signs up (DEC-28), each learner
preparing for the AmirNet English exam (target 134+, personal). A fixed travel-journal
story through four countries wraps vocabulary, grammar, reading, restatement, listening
and writing practice. A country opens only after every mandatory unit has independent
evidence and delayed checks. Source of truth: `docs/spec/` (index in
`docs/spec/TRACEABILITY.md`) and `docs/decisions.md`. Feature spec and plan:
`specs/001-amirnet-learning-app/`.

## Scope and non-goals

In scope: open sign-up (no email confirmation), sign-in, diagnosis, daily plan, spaced reviews, mastery
evidence and country gates, story stations, dictionary and grammar notebook, writing
with encrypted drafts, weekly simulations, readiness counts, reminders, weekly report.
No backups (DEC-21, user decision).

Non-goals: AI calls of any kind (DEC-04); score or exemption prediction; anything shared between users (rankings, social);
offline learning beyond local draft saving; any paid service; copying NITE material.

## Stack

- TypeScript 5.9, React 19, Vite 8, static PWA on GitHub Pages (public repository,
  Vite `base` `/amirnet/`).
- Supabase Free: Auth (email/password, open sign-up without email confirmation, no custom SMTP),
  Postgres with RLS, SQL functions, pg_cron, one Edge Function for Web Push.
- `@supabase/supabase-js` in the browser; `@electric-sql/pglite` for database tests.
- ts-fsrs 5.4 (pinned) for review scheduling.
- Tooling: Node 22, npm, Vitest 4 (jsdom), ESLint 10, typescript-eslint.
- Build-time content tools: Piper TTS (audio), JSON content files, validators.

## Components (what each does and owns)

| Component | Path | Owns |
|---|---|---|
| Time rules | `src/core/time.ts` | Asia/Jerusalem local day, elapsed-hours checks, next local midnight |
| FSRS wrapper | `src/core/fsrs.ts` | review scheduling only; never decides mastery |
| Mastery evidence | `src/core/mastery.ts` | evidence validity, sense state, delayed-check windows |
| Country gate | `src/core/gate.ts` | `ever_verified_valid`, gate evaluation, append-only unlocks |
| Planner | `src/core/planner.ts` | daily task order by task kind, backlog rule, day budget |
| Exam profile | `src/core/examProfile.ts`, `content/exam-profiles/` | versioned exam structure |
| Content schema | `src/content/` | item schema and validation |
| i18n | `src/i18n/`, `src/locales/he/` | Hebrew UI strings; the only place for Hebrew UI text |
| App shell | `src/main.tsx`, `src/App.tsx`, `index.html` | RTL document, screens (later) |
| Guards | `scripts/` | `check:hebrew` and content validation |
| Database | `supabase/migrations/` | schema, RLS, `security definer` RPCs (one migration file per area) |
| DB test harness | `src/db/testing/` | PGlite with a Supabase `auth` stub; `asUser` / `asAnon` helpers |
| Auth | `src/auth/` | Supabase client from `VITE_SUPABASE_*` env; sign-in, reset, sign-out results |
| Screens | `src/screens/` | sign-in and reset form (sprint 2), learning screens later |

`src/core` is pure: no DOM, no network, no `Date.now()` inside rules — callers pass the
server time in. This keeps every learning rule unit-testable and keeps the device clock
out of gate decisions.

## Data model

Entities (full list in the feature spec): learner settings; content version and item
(family id, target senses, evidence type, accepted answers, licence); sense; attempt
(shown/submitted/decided server times, aid, confidence, result); evidence; FSRS memory
state per sense and knowledge type; daily plan and tasks (immutable ids and order);
country, chapter, station, append-only unlock log; simulation and sections; draft
(ciphertext only; key in a separate table; `expires_at` =
`created_at` + 30 days); reminder log.

Lifecycle rules: events stored in UTC; study day in Asia/Jerusalem; draft text and keys
denied from `expires_at` and hard-deleted by a 5-minute cron; no backups (DEC-21).

## Interfaces and contracts between components

- Mastery and gate consume evidence events with server timestamps (exact shape set in
  `src/core/mastery.ts` by task S01-T6).
- The planner consumes plain inputs (prior tasks, due reviews, matured checks, new-unit
  candidates, simulation obligation, day budget) and returns an ordered task list with a
  reason; it does not call FSRS or the database.
- The FSRS wrapper maps a decided attempt to an FSRS rating (failure → Again; never Hard
  for a wrong answer); undecided outcomes (`uncertain`, `pending`, `invalid_item`,
  `assisted`) produce no FSRS update.
- Hebrew text is read only through the i18n loader or Hebrew content files.

## Testing strategy (which commands prove what)

| Command | Proves |
|---|---|
| `npm run lint` | ESLint rules pass |
| `npm run typecheck` | TypeScript compiles with `strict` |
| `npm test` | Vitest unit tests for core rules, shell and validators |
| `npm run check:hebrew` | no Hebrew characters outside `src/locales/he/**` and `content/**/he/**` |
| `npm test` (`src/db/*.test.ts`) | migrations apply in order; RLS isolates two learners; anon reads nothing; RPCs enforce the rules |
| `git diff --check` | no whitespace errors |

Tests never call the network, Supabase or any AI service. Database tests use PGlite
in-process (DEC-26). Rule tests pass explicit
timestamps.

## Decisions (dated, with the reason)

- 2026-12-10 — Full decision list in `docs/decisions.md` (DEC-01…DEC-25).
- 2026-12-10 — Pure `src/core` library first, so learning rules are built and verified
  before any cloud account exists (DEC-24).
- 2026-12-10 — ts-fsrs pinned to 5.4.x because 6.x requires Node 24 and the toolchain is
  Node 22.
- 2026-12-10 — TypeScript pinned to 5.9.x for a stable `tsc`.
- 2026-12-10 — Hosting moved to GitHub Pages and reset email to Supabase's built-in
  sender, leaving one new account (a Supabase project) (DEC-16, DEC-19, DEC-25).
- 2026-12-10 — Open sign-up, signed in at once (no email confirmation), no privacy
  notice; forgotten passwords reset by the operator; data
  stays per user under RLS (DEC-28, RISK-05).
- 2026-12-10 — No backups and a single repository, by the user's decision (DEC-21,
  RISK-04).
- 2026-12-10 — SQL tested in PGlite with a Supabase auth stub; tables are read-only for
  the learner and all writes go through `security definer` functions (DEC-26, DEC-27).
