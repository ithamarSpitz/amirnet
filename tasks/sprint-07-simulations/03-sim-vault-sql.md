---
id: S07-T3
stage: 1
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261214000100_simulations.sql
  - src/db/simulations.test.ts
  - src/db/security.test.ts
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
  - docs/spec/10-privacy-storage-recovery.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:migrations
  - npm run check:hebrew
---

# Goal

The database records simulation sessions with a server deadline per section, refuses
answers after the deadline, and never offers an exposed section again.

## Background

Spec §8: server deadline per section; answers saved; no time carry-over; a technical
refresh does not reset the deadline; intentional pause is practice only; network loss,
pause, device, aid and early exposure disqualify readiness without deleting practice; a
question shown, even unanswered, is not fresh. DEC-31 fixes the v1 rules. DEC-27:
tables grant the learner `select` only under RLS; writes go through `security definer`
functions with `set search_path = public, pg_temp`. DEC-26: SQL is tested in PGlite
through `src/db/testing/harness.ts`; `src/db/drafts.test.ts` shows the pattern
including a replaceable clock (`draft_now()`). `npm run check:migrations` checks RLS and
`search_path`. `src/db/security.test.ts` checks every public table: RLS on, no anon
access, no direct writes, and isolation (each learner sees only their own rows, and
both learners must have rows in every table that learners can read).

## Decisions (do not reopen)

0. New files: `supabase/migrations/20261214000100_simulations.sql` and
   `src/db/simulations.test.ts`.
1. Tables (all `on delete cascade` from `auth.users` or the parent):
   - `simulation_sessions (id uuid pk default gen_random_uuid(), user_id uuid not null,
     mode text check in ('practice','readiness'), profile_id text not null,
     profile_version int not null, bank_version int not null, algorithm text not null,
     started_at timestamptz not null, finished_at timestamptz null, status text check
     in ('active','finished','abandoned'), paused_at timestamptz null,
     paused_remaining_ms int null, disqualified text[] not null default '{}')`, with a
     partial unique index allowing one `active` session per user;
   - `simulation_sections (session_id uuid references simulation_sessions, position int
     check 1–6, section_id text not null, section_type text not null, level smallint
     check 1–3, minutes int check 1–60, opened_at timestamptz not null, deadline_at
     timestamptz not null, closed_at timestamptz null, close_reason text null check in
     ('answered','expired'), primary key (session_id, position))`;
   - `simulation_answers (session_id uuid, position int, question_id text, choice
     smallint null check 0–3, outcome text null check in ('correct','incorrect'),
     flagged boolean not null default false, saved_at timestamptz not null, primary key
     (session_id, question_id), foreign key (session_id, position) references
     simulation_sections)`;
   - `simulation_exposures (user_id uuid, section_id text, session_id uuid, exposed_at
     timestamptz not null, primary key (user_id, section_id))`.

   Each table has `user_id` (add it to sections and answers too) for RLS, enables RLS,
   revokes everything from `public`, `anon`, `authenticated`, `service_role`, grants
   `select` to `authenticated` and has a select policy `user_id = auth.uid()`.
2. `public.sim_now()` (`stable`, returns `now()`) is the only clock; execute revoked
   from `public` and `anon`, granted to `authenticated`.
3. Functions (`security definer`, `set search_path = public, pg_temp`, execute to
   `authenticated` only). Errors raise with the code as the message: `not_authenticated`
   (28000), `not_found` (P0002, missing or someone else's), `invalid_input` (22023),
   and P0001 with message `active_exists`, `out_of_order`, `exposed`, `section_closed`,
   `not_active`. Check order: authenticated → found → active → input → the rest.
   - `start_simulation(p_mode, p_profile_id, p_profile_version, p_bank_version,
     p_algorithm)` returns `(session_id, started_at)`; `active_exists` if the caller has
     an active session.
   - `open_section(p_session_id, p_position, p_section_id, p_section_type, p_level,
     p_minutes)` returns `(opened_at, deadline_at)` with `deadline_at = opened_at +
     p_minutes`. Position 1 first, then only after the previous position is closed
     (`out_of_order`); a previous section past its deadline but not closed is closed as
     `expired` first. `exposed` if the caller has an exposure for `p_section_id`.
     Inserts the exposure. Refused while paused (`not_active`).
   - `save_sim_answer(p_session_id, p_position, p_question_id, p_choice, p_outcome,
     p_flagged)` upserts the answer and returns `saved_at`; `section_closed` if the
     section is closed or `sim_now() >= deadline_at`, or the session is paused.
     `p_choice` and `p_outcome` are both null (flag only) or both set.
   - `close_section(p_session_id, p_position)` returns `close_reason`: `expired` if
     `sim_now() >= deadline_at`, else `answered`; closing a closed section returns its
     stored reason (idempotent).
   - `pause_simulation(p_session_id)` stores `paused_at` and the open section's
     remaining ms; in `readiness` mode it also adds `pause` to `disqualified`.
     `resume_simulation(p_session_id)` sets the open section's `deadline_at =
     sim_now() + paused_remaining_ms` and clears the pause. Both are no-ops returning
     normally when already in that state.
   - `disqualify_simulation(p_session_id, p_reason)` adds one of `network_loss`,
     `device`, `aid`, `exposure`, `pause` to `disqualified` once (idempotent).
   - `finish_simulation(p_session_id, p_abandon boolean)` sets `finished_at` and status
     `finished` (all six positions closed, else `out_of_order`) or `abandoned`.
4. `src/db/security.test.ts` (existing) seeds rows for both learners in every readable
   table; the new tables would be empty and fail its isolation test. Change that file
   only in `seed()`: for each learner, start a practice simulation, open position 1
   with section id `sim-sc-l2-1`, save one answer and pause it, so all four new tables
   have rows. Change nothing else in it.
5. Brief-check answers:
   - `close_section` on a paused session raises `not_active`.
   - An answer for a `question_id` already saved under a different position raises `invalid_input`.
   - `finish_simulation` (not abandoning) first closes a sixth section past its deadline as `expired`.
   - `disqualify_simulation` on a finished or abandoned session raises `not_active`.
   - `simulation_exposures.session_id` references `simulation_sessions` with `on delete cascade`.
   - `sim_now()` is also `security definer` with `set search_path = public, pg_temp`, like `draft_now()`.
   - `save_sim_answer` on a session that is not active raises `not_active`; on a paused active session it raises `section_closed`.

## Acceptance criteria

1. `simulations.test.ts`: learner B cannot open, answer, close, pause or finish A's
   session (`not_found`); anon cannot execute any function; `authenticated` cannot
   insert, update or delete any of the four tables.
2. With `sim_now()` replaced as superuser: an answer saved one second before the
   deadline succeeds; at the deadline it raises `section_closed`; `close_section` then
   returns `expired`.
3. Opening position 2 before 1 is closed raises `out_of_order`; opening a section id
   used in an earlier session raises `exposed`; a second `start_simulation` while one is
   active raises `active_exists`.
4. Pause then resume after 10 minutes of replaced clock leaves the same remaining time;
   pausing a readiness session adds `pause` to `disqualified`; a practice pause does
   not.
5. `finish_simulation` with fewer than six closed positions raises `out_of_order`
   unless abandoning.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:migrations` and
   `npm run check:hebrew` pass, including the existing `security.test.ts`.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network in tests, no secrets, no real learner text in fixtures (synthetic only).
  Hebrew only in `src/locales/he/**` and `content/**/he/**`.
- Do not commit; the harness owns commits.
