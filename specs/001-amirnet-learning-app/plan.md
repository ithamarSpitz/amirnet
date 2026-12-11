# Implementation Plan: AmirNet learning app

**Branch**: `001-amirnet-learning-app` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-amirnet-learning-app/spec.md`

## Summary

A Hebrew right-to-left PWA, open to anyone who signs up, for learners preparing for AmirNet. The learning core
(planner, mastery evidence and gate, FSRS scheduling, exam profile, content validation,
time rules) is pure TypeScript with unit tests, so it can be built and verified before any
cloud account exists. Supabase Free supplies auth, Postgres with RLS, scheduled jobs and
one push function; GitHub Pages serves the static build. No AI calls. All choices are
in `docs/decisions.md`.

## Technical Context

**Language/Version**: TypeScript 5.9 (pinned), Node 22 LTS for tooling

**Primary Dependencies**: React 19, Vite 8, ts-fsrs 5.4 (6.x needs Node 24), Vitest 4
with jsdom and Testing Library, ESLint 10 with typescript-eslint

**Storage**: Supabase Postgres (later sprints); IndexedDB for encrypted drafts only

**Testing**: `npm run lint`, `npm run typecheck`, `npm test` (Vitest), `npm run
check:hebrew`; SQL migrations tested in PGlite with a Supabase auth stub (DEC-26)

**Target Platform**: Chrome on Android and desktop browsers, installable PWA

**Project Type**: Web application (static front end plus a managed back end)

**Performance Goals**: first screen usable within 3 s on a mid-range Android phone over
4G; planner computes a day in under 50 ms on the device

**Constraints**: zero cost; Free tiers only; no AI; Hebrew only in resource files; device
clock never decides a gate; UTC storage, Asia/Jerusalem study day

**Scale/Scope**: open sign-up within Supabase Free limits (DEC-28), four countries, about 600 entries (≈900 senses), ~25
screens

## Constitution Check

No project constitution exists (`.specify/memory/constitution.md` absent). The binding
rules come from `docs/spec/00-authority-and-status.md`, the AGENTS contract and
`docs/decisions.md`:

- Zero cost, no account created without the user's yes — PASS (sprint 1 uses no cloud).
- No AI calls — PASS (no AI dependency anywhere in the plan).
- Hebrew only in resource files — PASS (enforced by `check:hebrew` in every task).
- Client (A) decisions not reopened — PASS.

## Project Structure

### Documentation (this feature)

```text
specs/001-amirnet-learning-app/
├── plan.md
├── spec.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
index.html
src/
├── main.tsx            # entry
├── App.tsx             # RTL shell
├── i18n/               # locale loader (reads src/locales/he)
├── locales/he/         # Hebrew UI strings (only place for Hebrew UI text)
├── core/               # pure learning logic: time, fsrs, mastery, gate, planner, examProfile
└── content/            # content schema and validators
content/
├── exam-profiles/      # versioned exam profile records
└── countries/<id>/     # English items + he/ glosses and story text (later sprints)
scripts/                # build-time checks (check-hebrew, validate-content)
supabase/               # migrations and edge function (later sprints)
```

**Structure Decision**: a single front-end project with a pure `src/core` library, so the
learning rules are testable without the browser or the cloud. Supabase code arrives in
its own directory when accounts exist.

## Delivery phases (sprints)

| Sprint | Outcome | Needs accounts |
|---|---|---|
| 1 Foundation | tooling, Hebrew guard, RTL shell, time rules, FSRS wrapper, mastery evidence, country gate, planner, exam profile, content schema and validator | no |
| 2 Data and auth | PGlite test harness; migrations with RLS and RPCs for settings, opportunities/attempts, daily plans, unlock log; cross-learner security test; Supabase client; sign-in and reset screen | no (Supabase only to deploy, later) |
| 3 Learning UI | diagnosis, daily plan screen, game templates (suitcase, café, archive, word factory, journal), dictionary and grammar notebook | no |
| 4 Drafts and privacy | AES-GCM drafts in IndexedDB, vault tables and expiry job, save states, reconnect reconciliation | Supabase |
| 5 Simulations | profile-driven simulation, deadline clock, error analysis, readiness view | no |
| 6+ Content | batches of words per brief from NGSL/NAWL (licences recorded), country by country: Switzerland, England, Italy, Japan; written by harness coders, independent cross-provider review, validators green; Piper audio; Commons images; after each sprint, check the run log for same-provider reviews (DEC-29) | no |
| 7 Operations | Web Push reminders, weekly report, paused-project page, GitHub Pages deploy (no backups, DEC-21) | Supabase, GitHub |

## Remaining sprints to go-live (proposed order)

This list replaces the numbering in the table above from sprint 4 on. Task counts are rough.

| Sprint | Scope | Tasks |
|---|---|---|
| 4 Deploy path | Pages build (base path, hash routes), GitHub Actions deploy workflow kept disabled until go-live, production env wiring, migration push checklist, smoke test against a local Supabase stub | ~4 |
| 5 Content: Switzerland | full first country: word batches from NGSL/NAWL with Hebrew glosses, grammar rules, story scenes, gate test; validators green; cross-provider review (DEC-29) | ~8 |
| **→ earliest usable go-live** | after sprint 5: sign-up, diagnosis, daily plan, four games, journal and notebook on one full country | |
| 6 Drafts | journal drafts in IndexedDB (AES-GCM), save states, reconnect reconciliation | ~5 |
| 7 Simulations | profile-driven simulation, deadline clock, error analysis, readiness view | ~7 |
| 8–10 Content | England, Italy, Japan: one country per sprint; Piper audio and Commons images | ~8 each |
| 11 Operations | Web Push reminders, weekly report, paused-project page (no backups, DEC-21) | ~4 |

## Sprint 1 task map

| Task | Deliverable | Spec |
|---|---|---|
| S01-T1 | npm project, TypeScript, Vite, Vitest, ESLint, pinned dependencies | DEC-15 |
| S01-T2 | `check:hebrew` guard | DEC-03, FR-002 |
| S01-T3 | RTL app shell with Hebrew locale loader | FR-002, §7 |
| S01-T4 | time rules (local day, elapsed hours, next local midnight) | DEC-23, §5.4, §11 |
| S01-T5 | FSRS scheduling wrapper | FR-005, §5.1 |
| S01-T6 | mastery evidence and delayed-check windows | FR-006, FR-007, §5.1, §5.4 |
| S01-T7 | country gate with ever-verified-valid | FR-008, §5.2, Q03 |
| S01-T8 | daily planner ordering | FR-004, §3.2, §5.3, B11 |
| S01-T9 | versioned exam profile | FR-012, §2.1, DEC-10 |
| S01-T10 | content item schema and validator | FR-016, §4, DEC-11 |

## Sprint 2 task map

| Task | Deliverable | Spec |
|---|---|---|
| S02-T1 | PGlite test harness with Supabase auth stub and default grants | DEC-26 |
| S02-T2 | `learner_settings` table and `save_settings` (no silent default) | FR-017, §3.1 |
| S02-T3 | opportunities, attempts, `evidence_events` view; idempotent submit with server times | FR-006, §5 time contract, B05 |
| S02-T4 | immutable daily plans and idempotent task completion | FR-004, §3.2 |
| S02-T5 | append-only country unlock log | FR-008, §5.2, Q03 |
| S02-T6 | Supabase client from env; sign-in/reset/sign-out result codes | FR-001, DEC-17, DEC-19 |
| S02-T7 | RTL sign-in and reset screen; App session switch | FR-001, FR-002, §7 |
| S02-T8 | catalog-driven RLS, grant and isolation sweep | FR-015, B07/B14 |

## Sprint 3 task map

| Task | Deliverable | Spec |
|---|---|---|
| S03-T1 | exercise model and deterministic grading | FR-009, §6 |
| S03-T2 | `LearningStore` interface and in-memory store | DEC-24, DEC-27 |
| S03-T3 | Supabase store, `server_now` and `get_plan` read functions | DEC-17, DEC-27 |
| S03-T4 | locale auto-loading, hash router, accessible RTL stylesheet | FR-002, §7 |
| S03-T5 | original Switzerland sample pack and its validator | §14.2, DEC-11 |
| S03-T6 | plan-today, task-exercise and answer-recording services | FR-004, FR-006, §3.2, §5.1 |
| S03-T7 | game shell and four templates with confidence and confirmed save | §6, §7 |
| S03-T8 | setup (no silent default) and Today screens | FR-017, §3.1–§3.2 |
| S03-T9 | dictionary and grammar notebook | §7 |
| S03-T10 | journal with gate status and missing units | FR-008, §5.2 |
| S03-T11 | diagnosis with "not yet measured" report | FR-003, §3.1 |
| S03-T12 | app routing, demo mode and play flow with gate-only unlock | FR-004, FR-008, §6 |
| S03-T13 | sign-up screen, signed in at once; reset text points to the operator | FR-001, DEC-19, DEC-28 |

## Complexity Tracking

None.

## Sprint 4 task map (deploy path, local only)

| Task | Stage | Output |
|---|---|---|
| S04-T1 | 1 | Vite base `/amirnet/` for builds; `check:dist` (base paths, assets present, no service-role key or `.env` in `dist/`) |
| S04-T5 | 1 | end-to-end jsdom smoke test: demo flow and sign-up flow |
| S04-T2 | 2 | `check:migrations` (naming, order, RLS on every table, `search_path` on definer functions, no drops) |
| S04-T3 | 3 | `CI` workflow on push/PR; `Deploy` workflow, manual only, public values from repository variables |
| S04-T4 | 3 | `docs/GO-LIVE.md` runbook; every remote step marked for operator OK |

## Sprint 5 task map (content: Switzerland)

| Task | Stage | Output |
|---|---|---|
| S05-T1 | 1 | fatigue answer kept by App for the session; smoke `it.todo` becomes a real test |
| S05-T2 | 2 | country-pack loader: batches and story with `review_status`; only `passed` shown (DEC-30); `countryPackProblems` validator |
| S05-T3..T8 | 3 | batches `ch-b01`..`ch-b05` (NGSL 1501–1612) and `ch-b06` (NAWL 1–60, ≤38 kept); all `pending_cross_provider` |
| S05-T9 | 4 | Switzerland story: opening, four chapters of stations, summary |

All sprint 5 content is written and reviewed by Claude (operator approval, 2026-12-11) and
stays hidden until the Codex cross-provider review passes. That review covers the
sprint 4 diffs and every sprint 5 batch, with a compact verdict per batch.

## Sprint 6 task map (drafts)

| Task | Stage | Output |
|---|---|---|
| S06-T1 | 1 | drafts vault migration: drafts, keys, versions; functions deny from `expires_at`; purge function; GO-LIVE pg_cron step |
| S06-T3 | 1 | AES-GCM encrypt/decrypt, non-extractable key, AAD draft id and version |
| S06-T4 | 1 | IndexedDB ciphertext copy (`fake-indexeddb` in tests), persistence request |
| S06-T2 | 2 | `DraftStore` port: memory and Supabase implementations, shared contract tests |
| S06-T5 | 3 | draft session: device-first save, debounced cloud save, offline lock, conflict choice, expiry |
| S06-T6 | 4 | Writing screen with honest save states |
| S06-T7 | 5 | `#writing` route, nav link, demo and Supabase wiring |

Written and reviewed by Claude (operator, 2026-12-11); the diffs join the Sunday Codex review.

## Sprint 7 task map (simulations)

| Task | Stage | Output |
|---|---|---|
| S07-T1 | 1 | test bank format, gated loader, validator (separate from practice), inventory rule |
| S07-T3 | 1 | simulation vault migration: sessions, sections with server deadlines, answers, exposures; pause, disqualify |
| S07-T4 | 1 | pure branching engine (`branch-e1`), validity, error analysis and readiness summary |
| S07-T2 | 2 | `bank-v1`: 18 original sections (69 questions), Hebrew explanations, pending review |
| S07-T5 | 2 | `SimStore` port: memory and Supabase implementations, shared contract tests |
| S07-T6 | 3 | simulation session: section picking, server clock, expiry, refresh resume, network-loss rule |
| S07-T8 | 3 | Readiness screen: counts only, not enough data, invalid runs explained |
| S07-T7 | 4 | Simulation screen: preflight, timed sections without aids, error analysis |
| S07-T9 | 5 | `#simulation` and `#readiness` routes, nav links, demo and Supabase wiring |

Written and reviewed by Claude (operator, 2026-12-11); the diffs and `bank-v1` join the
Sunday Codex review. Scope: DEC-31.
