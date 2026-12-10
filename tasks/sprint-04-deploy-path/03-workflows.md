---
id: S04-T3
stage: 3
model_class: worker
timeout_minutes: 30
review: true
allow_protected: false
depends_on:
  - S04-T1
  - S04-T2
allowed_paths:
  - .github/workflows/ci.yml
  - .github/workflows/deploy.yml
  - scripts/workflows.test.ts
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The repository has a CI workflow that runs every check on push and pull request, and a
deploy workflow that publishes `dist/` to GitHub Pages only when started by hand.

## Background

DEC-16 in `docs/decisions.md`: GitHub Pages from the public `amirnet` repository,
deployed by GitHub Actions; DEC-21: no backup workflow. The operator enables Pages and
starts the first deploy at go-live; until then nothing may deploy on its own. The browser
build reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; both are public values and
are stored as repository variables (`vars.*`), not secrets. S04-T1 added
`check:dist` and S04-T2 added `check:migrations` to `package.json`. The user's other
project deploys with `actions/checkout@v4`, `actions/setup-node@v4`,
`actions/upload-pages-artifact@v3` and `actions/deploy-pages@v4`; use those versions.

## Decisions (do not reopen)

0. New files: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` and
   `scripts/workflows.test.ts`.
1. `ci.yml` (name `CI`): `on: push` and `pull_request` for branch `main`;
   `permissions: contents: read`; one `ubuntu-latest` job: checkout, setup-node with
   `node-version: 22` and `cache: npm`, then `npm ci`, `npm run lint`,
   `npm run typecheck`, `npm test`, `npm run check:hebrew`, `npm run check:migrations`,
   `npm run build`, `npm run check:dist`. No env values.
2. `deploy.yml` (name `Deploy`): `on: workflow_dispatch` only (no push, schedule or
   other trigger); `permissions: contents: read, pages: write, id-token: write`;
   `concurrency: { group: pages, cancel-in-progress: false }`. Job `build`: the same
   checks as CI, then `npm run build` with `env` `VITE_SUPABASE_URL: ${{
   vars.VITE_SUPABASE_URL }}` and `VITE_SUPABASE_ANON_KEY: ${{
   vars.VITE_SUPABASE_ANON_KEY }}`, then `npm run check:dist`, then
   `actions/upload-pages-artifact@v3` with `path: dist`. Job `deploy` (`needs: build`,
   `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`)
   runs `actions/deploy-pages@v4` with `id: deployment`.
3. Neither workflow uses `secrets.*`, `pull_request_target`, or a `service_role` key.
4. `scripts/workflows.test.ts` reads both files as text (no YAML dependency) and checks
   the rules above with simple line and substring checks.

## Acceptance criteria

1. The test fails if `deploy.yml` contains a `push:`, `schedule:` or
   `pull_request` trigger, and passes for the files as written.
2. The test checks that `deploy.yml` uses `vars.VITE_SUPABASE_URL` and
   `vars.VITE_SUPABASE_ANON_KEY` and that neither file contains `secrets.` or
   `service_role`.
3. The test checks that `ci.yml` runs `npm ci`, lint, typecheck, test, check:hebrew,
   check:migrations, build and check:dist, in that order.
4. Every `uses:` line in both files is one of the four pinned actions above.
5. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not push, run `gh`, or call any network service. No new dependencies, no Hebrew.
- Do not commit; the harness owns commits.
