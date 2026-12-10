---
id: S04-T4
stage: 3
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S04-T1
  - S04-T2
allowed_paths:
  - docs/GO-LIVE.md
context:
  - architecture
  - decisions
  - docs/spec/09-delivery-gates.md
environment: null
verification:
  - npm run check:hebrew
---

# Goal

`docs/GO-LIVE.md` is the operator's exact, ordered checklist for taking the app live,
with every step that touches a remote system marked as needing the operator's OK.

## Background

`docs/decisions.md`: DEC-16 (GitHub Pages, base `/amirnet/`, public repository
`ithamarSpitz/amirnet`, deploy by the manual `Deploy` workflow from S04-T3), DEC-19 (no
custom SMTP; the operator resets forgotten passwords), DEC-21 (no backups), DEC-26
(migrations in `supabase/migrations/`, pushed with `supabase db push`), DEC-28 (open
sign-up, email confirmation off, rate limits set in the dashboard). The Supabase project
already exists; its URL and anon key are in the gitignored `.env.local`. S04-T1 added
`npm run check:dist` and S04-T2 added `npm run check:migrations`.

## Decisions (do not reopen)

0. New file: `docs/GO-LIVE.md`, in English.
1. Sections in this order: Preconditions (all local checks green on `main`, including
   `check:migrations` and `check:dist`); Database (`supabase link --project-ref <ref>`,
   `supabase db push --dry-run`, review the listed files, then `supabase db push`);
   Auth settings in the dashboard (Confirm email off; Site URL
   `https://ithamarspitz.github.io/amirnet/`; that URL as an allowed redirect; sign-up and
   sign-in rate limits); Repository variables (`VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY` via `gh variable set`, never secrets, never the service role
   key); Push `main`; Pages (Settings → Pages → Source: GitHub Actions); Deploy (run the
   `Deploy` workflow with `gh workflow run deploy.yml`); Smoke test on the live URL (sign
   up a test account, set up, answer one exercise, reload and see it kept, sign out and
   in); Rollback (re-run `Deploy` on the previous commit; a bad migration is fixed by a
   new forward migration, never by editing a pushed one).
2. Each step that changes a remote system starts with **Operator OK required**. Each step
   gives the exact command or dashboard path, and what to check afterwards.
3. No real keys, passwords or project secrets in the file; the project ref is written as
   `<project-ref>`.
4. Preconditions list exactly the CI commands, in order: `npm ci`, `npm run lint`,
   `npm run typecheck`, `npm test`, `npm run check:hebrew`, `npm run check:migrations`,
   `npm run build`, `npm run check:dist`, plus `git status` clean on `main`.
5. Rate limits: keep Supabase's default values and record the numbers seen in the
   dashboard (Authentication → Rate Limits) in the checklist; no thresholds are invented.
6. Rollback of the site: `git revert` the bad commit on `main`, push (Operator OK
   required), then run `Deploy` again. No tags or workflow inputs.
7. The smoke test is also **Operator OK required** (it creates an account on the live
   project); afterwards the operator deletes the test user in Authentication → Users.

## Acceptance criteria

1. `docs/GO-LIVE.md` exists with the sections of decision 1 in that order.
2. Every remote step (link, db push, auth settings, variables, push, Pages, deploy,
   smoke test, rollback) is marked **Operator OK required**.
3. The file contains no key, JWT or password, and no Hebrew.
4. `npm run check:hebrew` passes.

## Rules

- Change only the files in `allowed_paths`. If work falls outside `allowed_paths`, stop
  and report it.
- Do not run any of the commands in the runbook. Do not read or print `.env.local`.
- Do not commit; the harness owns commits.
