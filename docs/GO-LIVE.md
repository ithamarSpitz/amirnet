# GO-LIVE checklist

The operator's ordered checklist for taking AmirNet live (DEC-16, DEC-19, DEC-21,
DEC-26, DEC-28). Follow the sections in order. Every step marked
**Operator OK required** changes a remote system: do not run it until the operator has
said OK for that step.

Never write a key, JWT or password into this file or into the repository. The project
reference is written as `<project-ref>`. The Supabase URL and anon key live only in the
gitignored `.env.local`.

## 1. Preconditions

Local only, nothing remote. On `main`, run in this order:

```
npm ci
npm run lint
npm run typecheck
npm test
npm run check:hebrew
npm run check:migrations
npm run build
npm run check:dist
git status
```

- [ ] Every command exits with code 0.
- [ ] `git status` reports a clean working tree on `main`.

Stop here if anything fails. Do not continue to the remote steps.

## 2. Database

**Operator OK required** (link, `db push`).

1. Link the local checkout to the project:
   ```
   supabase link --project-ref <project-ref>
   ```
   Check: the command ends without error.
2. Preview the migrations:
   ```
   supabase db push --dry-run
   ```
   Check: review the listed files. They must be exactly the files in
   `supabase/migrations/` that are not yet applied, and nothing else. The newest one,
   `20261222000100_skill_practice.sql`, only widens the plan task kind check with
   `skill_practice` (word-skill practice); it changes no data.
3. Apply them. **Operator OK required** again, after reviewing the dry-run list (writes the live database):
   ```
   supabase db push
   ```
   Check: the command ends without error. In the dashboard (Table Editor) the expected
   tables exist. Running `supabase db push --dry-run` again lists nothing to push.
4. Schedule the draft purge. **Operator OK required** (changes the live project).
   Enable `pg_cron` (Dashboard → Database → Extensions), then run in the SQL editor:
   ```
   select cron.schedule('purge-expired-drafts', '*/5 * * * *', 'select public.purge_expired_drafts()');
   ```
   Check: `select jobname, schedule, active from cron.job;` lists `purge-expired-drafts`
   with `*/5 * * * *` and `active = true`.
   Also schedule the spelling-detail purge (per-word spelling-error rows older than 30 days
   are folded into per-learning-day counts and deleted):
   ```
   select cron.schedule('purge-spelling-details', '17 3 * * *', 'select public.purge_spelling_details()');
   ```
   Check: `cron.job` lists `purge-spelling-details` with `17 3 * * *` and `active = true`.

## 3. Auth settings in the dashboard

**Operator OK required** (every setting below changes the live project).

Dashboard path: Authentication, in project `<project-ref>`.

- [ ] Sign In / Providers → Email → **Confirm email** is off (DEC-28).
- [ ] URL Configuration → **Site URL** is `https://ithamarspitz.github.io/amirnet/`.
- [ ] URL Configuration → **Redirect URLs** contains `https://ithamarspitz.github.io/amirnet/`.
- [ ] Rate Limits: keep Supabase's default values. Do not invent thresholds. Record the
  numbers seen in Authentication → Rate Limits:
  - Sign-ups and sign-ins (per IP): `____` per `____`
  - Emails sent: `____` per `____`
  - Token refreshes: `____` per `____`
  - Sign-ups / sign-ins as listed on the page, any other row: `____`

Check: reload the page and confirm every value was kept. No custom SMTP is configured
(DEC-19); the operator resets forgotten passwords.

## 4. Repository variables

**Operator OK required** (writes to the GitHub repository `ithamarSpitz/amirnet`).

Set these as repository **variables**, never secrets, and never the service role key.
Only the project URL and the anon key are used; the anon key is public by design and is
protected by row level security.

```
gh variable set VITE_SUPABASE_URL --repo ithamarSpitz/amirnet
gh variable set VITE_SUPABASE_ANON_KEY --repo ithamarSpitz/amirnet
```

Each command prompts for the value; paste it from `.env.local` into the prompt. Do not
put the value on the command line, in shell history or in this file.

Check: `gh variable list --repo ithamarSpitz/amirnet` shows both names. No secret was
created, and the service role key appears nowhere.

## 5. Push `main`

**Operator OK required** (publishes the code in a public repository).

```
git push origin main
```

Check: `git log origin/main -1` equals `git log main -1`. Before pushing, confirm that
`git status` is clean and that no `.env*` file is tracked (`git ls-files | grep -i env`
lists only example files, if any).

## 6. Pages

**Operator OK required** (changes repository settings).

Dashboard path on GitHub: repository `ithamarSpitz/amirnet` → Settings → Pages →
Build and deployment → **Source: GitHub Actions**.

Check: the Pages settings page shows the source as GitHub Actions. The base path is
`/amirnet/` (DEC-16).

## 7. Deploy

**Operator OK required** (publishes the site).

```
gh workflow run deploy.yml --repo ithamarSpitz/amirnet
gh run list --workflow deploy.yml --repo ithamarSpitz/amirnet --limit 1
gh run watch --repo ithamarSpitz/amirnet
```

Check: the run finishes green. Open `https://ithamarspitz.github.io/amirnet/`; the app
loads, and no request in the browser network tab returns 404 for assets under
`/amirnet/`.

## 8. Smoke test on the live URL

**Operator OK required** (creates an account on the live project).

On `https://ithamarspitz.github.io/amirnet/`:

1. Sign up a test account (use a throwaway address and password; do not record them
   here).
2. Complete the first-time setup.
3. Answer one exercise.
4. Reload the page. Check: the answer and the setup are kept.
5. Sign out, then sign in again with the same account. Check: the data is still there.

Afterwards, **Operator OK required** (deletes a live account), the operator deletes the test user: Dashboard → Authentication → Users →
select the test user → Delete. Check: the user no longer appears in the list.

## 9. Rollback

**Operator OK required** (each action below changes a remote system).

Site:

1. On `main`, revert the bad commit. For a merge commit (the harness merges every
   stage; `git cat-file -p <bad-commit>` shows two `parent` lines), keep the first
   parent:
   ```
   git revert -m 1 <bad-commit>
   ```
   For an ordinary commit, `git revert <bad-commit>`.
2. Push it:
   ```
   git push origin main
   ```
3. Run `Deploy` again:
   ```
   gh workflow run deploy.yml --repo ithamarSpitz/amirnet
   ```

Check: the run is green and the live URL shows the previous behaviour. No tags and no
workflow inputs are used.

Database: a bad migration is fixed by a **new forward migration** in
`supabase/migrations/`, pushed with `supabase db push` (after `--dry-run`, as in
section 2). Never edit a migration that has already been pushed. There are no backups
(DEC-21), so review every migration before it is pushed.
