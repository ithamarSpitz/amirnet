# Fix reports: operator guide

Learners file bug reports and edit suggestions on the fix page. Each report is a chat with a
status. This CLI lets the operator read the reports and answer them. It runs locally with the
service key. Learners never see it and it never enters `dist/`.

## Setup

Create `.env.operator` in the repository root (it is gitignored; never commit it):

```
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key>
```

Real environment variables work too and win over the file. If a variable is missing, the
tool names it and exits 1. The key is never printed.

Run commands with `npm run fix-reports -- <command>` or `node scripts/fix-reports.ts <command>`.

## Commands

| Command | What it does |
| --- | --- |
| `list [--status S\|all]` | Table of id, created, kind, status, unread-by-team, preview. Default: `new` reports plus reports whose newest learner message is newer than the last team message. |
| `show <id>` | The report and its thread as text. |
| `download <id> [--out dir]` | Saves the screenshot and thread images. Default folder `fix-downloads/<id>/`. Prints the file paths. |
| `message <id> --text "..." [--image p.png]` | Plain team chat message, optional image. Status unchanged. |
| `reply <id> --text "..." [--status explained]` | Team reply, optionally setting the status. |
| `propose <id> --text "..." --image p.png` | Uploads the mockup, posts a proposal, sets `proposed`. |
| `status <id> <status> [--text "..."]` | Sets the status; the optional text goes in a status message. |

Examples:

```
npm run fix-reports -- list
npm run fix-reports -- show 3f2a...
npm run fix-reports -- reply 3f2a... --text "This is by design." --status explained
npm run fix-reports -- propose 3f2a... --text "Like this?" --image mock.png
npm run fix-reports -- status 3f2a... in_progress
```

Images must be PNG, JPEG or WebP and at most 5 MB. They are uploaded to
`fix-reports/<owner uid>/<id>/team/<uuid>.<ext>` before the message is posted.

Note: the database only allows the team to post `reply`, `proposal` and `status` messages, so
`message` posts a `reply` that leaves the status unchanged.

## Status flow

`new` → `explained` (the team answered) or `proposed` (a change with a mockup) →
`approved` (the learner approves a proposal) → `in_progress` → `done`.

The learner moves `proposed` to `approved`; the operator sets every other status. `status`
accepts any value, so a report can be moved back.

## Privacy

Screenshots may show learner data. Keep downloads local, never commit or share them, and
delete `fix-downloads/` when you are done.
