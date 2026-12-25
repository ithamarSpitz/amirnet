---
id: S23-T1
stage: 1
model_class: hard_worker
timeout_minutes: 200
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - supabase/migrations/20261225000100_fix_reports.sql
  - src/db/**
  - src/data/**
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

Data layer for the new "fix page". A signed-in learner sends a bug report or an edit
suggestion: text plus an optional screenshot. Each report has a thread and a status. The
team (the operator, using the service key from CLI scripts in S23-T3) replies,
proposes a change with a mockup image, and moves the status. The learner may comment
on a proposal and approve it. S23-T2 builds the screens on the store API you add here.

## Each report is its own chat

Messages go both ways, any number of them, and any message from either side may carry
one optional image. The status belongs to the chat, not to a message.

## Statuses

`new` → `explained` (team reply: why, and what we can do) or `proposed` (team mockup
image plus text) → `approved` (the learner approved a proposal) → `in_progress` →
`done`. The team may set any status. The learner can change status in one way only:
approving the latest proposal moves a `proposed` report to `approved`. A learner
comment never changes the status.

## Migration: `supabase/migrations/20261225000100_fix_reports.sql`

This is the only migration. Follow the style and rules of the existing migrations and
`scripts/check-migrations.ts`: RLS on every table, `security definer` functions with
`set search_path`, no forbidden statements.

- `public.fix_reports`:
  - `id`, `owner` (references `auth.users`), `kind` (`bug` | `suggestion`);
  - `body` (non-empty text, up to 4000 characters);
  - `screenshot_path` (nullable);
  - `status`, with a check constraint for the six values;
  - `created_at`, `updated_at`, and `owner_seen_at` (when the learner last opened the
    thread).
- `public.fix_messages`:
  - `id`, `report_id`, `author` (`learner` | `team`);
  - `kind` (`comment` | `reply` | `proposal` | `approval` | `status`);
  - `body`, `image_path` (nullable), `created_at`.
- RLS:
  - An authenticated learner can select their own reports and the messages of those
    reports, and nothing else.
  - Anon gets nothing.
  - All learner writes go through `security definer` functions that check
    `auth.uid()`:
    - `submit_fix_report(kind, body, screenshot_path)`;
    - `add_fix_comment(report_id, body, image_path)`, where `image_path` is nullable and must be under the caller's own `<uid>/` prefix;
    - `approve_fix_proposal(report_id)`: allowed only when the status is `proposed`.
      It adds an `approval` message.
    - `mark_fix_seen(report_id)`.
  - No direct insert, update or delete by learners.
  - The team writes with the service role, which bypasses RLS. Also add
    `team_post_fix_message(report_id, kind, body, image_path, new_status)`, where `new_status` is nullable and null keeps the status, executable
    only by `service_role` (revoke it from public, anon and authenticated). It inserts
    the message and sets the status in one transaction.
- Storage:
  - A private bucket `fix-reports` (`public = false`), size limit 5 MB, mime types
    `image/png`, `image/jpeg` and `image/webp`. Insert it into `storage.buckets` with
    `on conflict do nothing`.
  - Policies on `storage.objects` for that bucket only:
    - An authenticated learner may insert and select objects whose first path segment
      is their own `auth.uid()`: `<uid>/<report-or-upload-id>/<file>`.
    - A learner may also select team images stored under their own `<uid>/` prefix.
    - Nothing for anon. Service bypasses.
- A read function `fix_unread_count()` for the badge. It counts the learner's reports
  that have a `team` message newer than `owner_seen_at`, or newer than `created_at`
  when the thread was never seen.

## Test database

`src/db/testing/supabase-stub.sql` stubs Supabase for PGlite. Add a minimal `storage`
schema: `storage.buckets`, `storage.objects` with `bucket_id`, `name` and `owner`, and
`storage.foldername(name)` returning text[], as Supabase defines them. Then the
migration and its storage policies run in tests. Keep the stub minimal and faithful.

## Store API

Add to `src/data/learningStore.ts`, and implement in `memoryStore.ts` and
`supabaseStore.ts`, with the same behaviour in both:

- `submitFixReport({ kind, body, screenshot?: Blob })`. For Supabase, upload the file to
  `fix-reports/<uid>/<new uuid>/<name>` first, then call the function.
- `listFixReports()`: newest first, with status, a short preview and an `unread` flag.
- `getFixThread(id)`: the report and its messages, oldest first.
- `addFixComment(id, body, image?: Blob)` (Supabase uploads to `fix-reports/<uid>/<report id>/<uuid>.<ext>` first), `approveFixProposal(id)`, `markFixSeen(id)`, and
  `fixUnreadCount()`.
- `fixImageUrl(path)`. Supabase returns a short-lived signed URL. The memory store
  returns an object URL or data URL.
- The memory store also needs a test-only way to add a team message or status, so
  S23-T2 can test the UI.

## Tests

`src/db/fixReports.test.ts`, on PGlite with the migration:

- A chat with several messages each way, some with images, keeps its order.
- Owner isolation: user B cannot see A's reports, messages or storage objects.
- Anon sees nothing.
- A learner cannot insert or update tables directly, and cannot call
  `team_post_fix_message`.
- `approve_fix_proposal` works only from `proposed`, and only for the owner.
- `fix_unread_count` changes after a team message and after `mark_fix_seen`.
- Storage policies: a learner can insert under their own uid prefix but not another's,
  and can select only their own objects.

Store tests for the memory store: the same flow as above. For the Supabase store, add
mapping tests in the style of `supabaseStore.test.ts`.

## Report

The migration name, and every function and policy, with one line each.
