---
id: S23-T3
stage: 2
model_class: hard_worker
timeout_minutes: 150
review: true
allow_protected: false
depends_on: [S23-T1]
allowed_paths:
  - scripts/fix-reports.ts
  - scripts/fix-reports.test.ts
  - package.json
  - docs/FIX-REPORTS.md
  - .gitignore
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run check:dist
---

# Goal

Operator CLI for the fix page (S23-T1 data model: `fix_reports`, `fix_messages`, bucket
`fix-reports`, function `team_post_fix_message`). The operator runs these scripts
locally with the service key. Learners never see them, and they never enter `dist/`.

## Script: `scripts/fix-reports.ts`

Run it with `node scripts/fix-reports.ts <command>`, as the other scripts run. Add an
npm script `fix-reports`.

- Environment: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, read from the
  environment or from a gitignored `.env.operator` file that the operator creates.
  Never print, log or write the key. If it is missing, print which variable is missing
  and exit 1. Error messages must not echo request headers.
- Commands:
  - `list [--status new|...|all]`: a table of id, created, kind, status, unread-by-team
    (that is, a learner message newer than the last team message) and a short preview.
    The default is new reports plus reports with a learner comment the team has not
    answered.
  - `show <id>`: the report and its thread as text.
  - `download <id> [--out dir]`: save the screenshot and the thread's images to a local
    folder. The default is `fix-downloads/<id>/`; add `fix-downloads/` to `.gitignore`.
    Print the file paths.
  - `message <id> --text "..." [--image path.png]`: posts a plain team chat message
    (kind `comment`) with an optional image, uploaded as in `propose`. The status does
    not change. With `show <id>`, the operator can read and write one chat.
  - `reply <id> --text "..." [--status explained]`: posts a team `reply`.
  - `propose <id> --text "..." --image path.png`: uploads the image to
    `fix-reports/<owner uid>/<id>/team/<uuid>.<ext>`, then posts a `proposal` and sets the
    status to `proposed`.
  - `status <id> <new|explained|proposed|approved|in_progress|done> [--text "..."]`.
- Writes go through `team_post_fix_message`. Use `@supabase/supabase-js`, which is
  already a dependency. Add no new dependencies.

## Docs: `docs/FIX-REPORTS.md`

The operator's guide:

- setup (`.env.operator`, never committed);
- each command, with an example;
- the status flow;
- a privacy note: screenshots may show learner data, so keep downloads local and delete
  them when done.

## Tests: `scripts/fix-reports.test.ts`

Inject a fake Supabase client. There is no network.

- argument parsing and errors;
- the missing-key message never contains a key value;
- `propose` and `message --image` upload first, then post;
- `status` validation;
- `list` filtering.

Also add a check that `scripts/fix-reports.ts` is not imported from `src/`.
`check:dist` already fails on `service_role` in `dist/`; keep it passing.
