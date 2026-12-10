# Architecture

## Goal and users

AmirNet ("Journal Around the World") is an exam-preparation web app for one learner
preparing for the AmirNet English exam (target 134+, personal). A fixed travel-journal
story through four countries wraps vocabulary, grammar, reading, restatement, listening
and writing practice. A country opens only after every mandatory unit has independent
evidence and delayed checks. Source of truth: `docs/spec/` (index in
`docs/spec/TRACEABILITY.md`) and `docs/decisions.md`. Feature spec and plan:
`specs/001-amirnet-learning-app/`.

## Scope and non-goals

In scope: sign-in (no public sign-up), diagnosis, daily plan, spaced reviews, mastery
evidence and country gates, story stations, dictionary and grammar notebook, writing
with encrypted drafts, weekly simulations, readiness counts, reminders, weekly report,
backups.

Non-goals: AI calls of any kind (DEC-04); score or exemption prediction; multiple users;
offline learning beyond local draft saving; any paid service; copying NITE material.

## Stack

- TypeScript 5.9, React 19, Vite 8, static PWA on Cloudflare Pages Free.
- Supabase Free: Auth (email/password, sign-ups off), Postgres with RLS, SQL functions,
  pg_cron, one Edge Function for Web Push.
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
| Back end (later) | `supabase/` | schema, RLS, RPCs, cron, push function |

`src/core` is pure: no DOM, no network, no `Date.now()` inside rules — callers pass the
server time in. This keeps every learning rule unit-testable and keeps the device clock
out of gate decisions.

## Data model

Entities (full list in the feature spec): learner settings; content version and item
(family id, target senses, evidence type, accepted answers, licence); sense; attempt
(shown/submitted/decided server times, aid, confidence, result); evidence; FSRS memory
state per sense and knowledge type; daily plan and tasks (immutable ids and order);
country, chapter, station, append-only unlock log; simulation and sections; draft
(ciphertext only; key in a separate table excluded from backups; `expires_at` =
`created_at` + 30 days); reminder log.

Lifecycle rules: events stored in UTC; study day in Asia/Jerusalem; draft text and keys
denied from `expires_at` and hard-deleted by a 5-minute cron; backups every 12 hours
without draft text or keys.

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
| `git diff --check` | no whitespace errors |

Tests never call the network, Supabase or any AI service. Rule tests pass explicit
timestamps.

## Decisions (dated, with the reason)

- 2026-12-10 — Full decision list in `docs/decisions.md` (DEC-01…DEC-25).
- 2026-12-10 — Pure `src/core` library first, so learning rules are built and verified
  before any cloud account exists (DEC-24).
- 2026-12-10 — ts-fsrs pinned to 5.4.x because 6.x requires Node 24 and the toolchain is
  Node 22.
- 2026-12-10 — TypeScript pinned to 5.9.x for a stable `tsc`.
