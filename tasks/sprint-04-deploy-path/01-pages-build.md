---
id: S04-T1
stage: 1
model_class: worker
timeout_minutes: 40
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - vite.config.ts
  - package.json
  - scripts/check-dist.ts
  - scripts/check-dist.test.ts
context:
  - architecture
  - decisions
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:dist
  - npm run check:hebrew
---

# Goal

`npm run build` produces a `dist/` that works when served from
`https://<user>.github.io/amirnet/`, and `npm run check:dist` proves it and proves that
no secret reached the bundle.

## Background

DEC-16 in `docs/decisions.md`: GitHub Pages from the public `amirnet` repository, Vite
`base` `/amirnet/`. Routes are hash routes (`src/app/router.ts`), so no `404.html`
fallback is needed. The browser gets only `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` (`src/auth/client.ts`); the anon key is public by design, a
`service_role` key must never ship. `dist/` is gitignored. `src/main.tsx` already builds
the reset redirect from `import.meta.env.BASE_URL`. A later task adds the GitHub Actions
workflows that call these scripts.

## Decisions (do not reopen)

0. New files: `scripts/check-dist.ts` and `scripts/check-dist.test.ts`.
1. `vite.config.ts` becomes `defineConfig(({ command }) => ({ ... }))` with
   `base: command === "build" ? "/amirnet/" : "/"`, so `npm run dev` and Vitest keep
   `/`. The existing `test` block (including the 30 s timeouts) stays unchanged.
2. `scripts/check-dist.ts` exports `checkDist(distDir: string, base: string): string[]`
   (a list of problems; empty means pass) and, when run directly
  , checks `dist` with base `/amirnet/`, prints each
   problem and exits 1 if there are any, else prints `check:dist OK` and exits 0. It
   uses only Node built-ins.
3. Problems it reports: `index.html` missing; a `src` or `href` in `index.html` that is
   neither absolute (`http`/`https`/`data:`) nor starts with `base`; a referenced
   local file that does not exist under `distDir`; any text file (`.html`, `.js`,
   `.css`, `.json`, `.map`, `.webmanifest`) containing `service_role` or a JWT
   (three base64url parts separated by dots, the first two starting with `eyJ`) whose decoded payload has `"role":"service_role"`; any file named
   `.env` or `.env.*`.
4. `package.json` gets `"check:dist": "node scripts/check-dist.ts"`. No other script
   or dependency changes.

## Acceptance criteria

1. `scripts/check-dist.test.ts` builds temp-dir fixtures: a correct dist passes; an
   `index.html` with `src="/assets/x.js"` fails for base `/amirnet/`.
2. A missing referenced asset fails; a JS file containing a JWT whose payload role is
   `service_role` fails; one whose role is `anon` passes.
3. A file named `.env.local` in the dist fails.
4. After `npm run build`, `dist/index.html` references `/amirnet/assets/...` and
   `npm run check:dist` prints `check:dist OK`.
5. `npm run dev` still serves at `/` (the config returns base `/` for `serve`).
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`,
   `npm run check:dist` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No network, no new dependencies, no secrets, no Hebrew in these files. Never read or
  print `.env.local`.
- Do not commit; the harness owns commits.
