---
id: S01-T1
stage: 1
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - package.json
  - package-lock.json
  - tsconfig.json
  - vite.config.ts
  - eslint.config.js
  - src/core/smoke.test.ts
context:
  - architecture
  - decisions
  - specs/001-amirnet-learning-app/plan.md
environment: null
verification:
  - npm ci --no-audit --no-fund
  - npm run lint
  - npm run typecheck
  - npm test
---

# Goal

The repository is an npm TypeScript project where `npm run lint`, `npm run typecheck`
and `npm test` succeed from a clean `npm ci`, and the `build` script is defined for
S01-T3 to make pass.

## Background

The repository holds only documentation so far: the translated specification under
`docs/spec/`, the decisions in `docs/decisions.md` (DEC-15 picks the front-end stack) and
the plan in `specs/001-amirnet-learning-app/plan.md`. There is no `package.json` yet.
Every later sprint 1 task adds TypeScript modules under `src/` and `scripts/` and runs
these npm scripts as its verification, so the scripts and dependencies set here are the
shared contract. The harness runs `npm ci` in each new worktree when `package-lock.json`
exists (see `harness.yaml`, `worktree.setup_commands`).

## Decisions (do not reopen)

1. Node 22 is the toolchain. Set `"engines": {"node": ">=22.12"}` and `"type": "module"`
   in `package.json`; set `"private": true` and `"name": "amirnet"`.
2. Pin exact versions (no `^` or `~`). Runtime dependencies: `react` 19.x, `react-dom`
   19.x, `ts-fsrs` **5.4.2** (6.x requires Node 24). Dev dependencies: `typescript`
   **5.9.3**, `vite` 8.x, `@vitejs/plugin-react` 6.x, `vitest` 4.x, `jsdom`,
   `@testing-library/react`, `@testing-library/dom`, `eslint` 10.x, `@eslint/js`,
   `typescript-eslint`, `globals`, `@types/react`, `@types/react-dom`, `@types/node`.
   Use the latest patch release of each that installs cleanly on Node 22.
3. npm scripts, exactly these names:
   - `"lint": "eslint ."`
   - `"typecheck": "tsc --noEmit"`
   - `"test": "vitest run"`
   - `"build": "tsc --noEmit && vite build"`
   - `"dev": "vite"`
4. `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `target` ES2022,
   `module` ESNext, `moduleResolution` Bundler, `jsx` react-jsx, `lib` [ES2022, DOM,
   DOM.Iterable], `types` [`node`], `noEmit: true`, `resolveJsonModule: true` (later
   tasks import JSON locale and profile files), `allowImportingTsExtensions: true`,
   `include` [`src`, `scripts`, `vite.config.ts`].
   `scripts/` will hold Node scripts written in TypeScript and run with Node's built-in
   type stripping, so they must stay type-checked by `tsc`.
5. `vite.config.ts` uses `@vitejs/plugin-react` and holds the Vitest config:
   `test.environment: "node"`, `test.include: ["src/**/*.test.{ts,tsx}",
   "scripts/**/*.test.ts"]`, `test.passWithNoTests: true`. Tests that need a DOM opt in
   per file with `// @vitest-environment jsdom`.
6. `eslint.config.js` is a flat config: `@eslint/js` recommended plus
   `typescript-eslint` recommended for `**/*.{ts,tsx}`, browser and node globals,
   ignoring `dist/`, `node_modules/`, `coverage/`.
7. `src/core/smoke.test.ts` is one trivial Vitest test proving the runner works; later
   tasks may delete it.
8. No `index.html` or `src/main.tsx` here; task S01-T3 adds the app shell. `npm run
   build` is therefore not part of this task's verification.

## Acceptance criteria

1. `npm ci --no-audit --no-fund` succeeds from the committed `package-lock.json` on
   Node 22.
2. `package.json` lists every dependency at an exact version, with `ts-fsrs` at
   `5.4.2` and `typescript` at `5.9.3`, and defines the five scripts in Decision 3.
3. `npm run typecheck` passes with the `tsconfig.json` options in Decision 4.
4. `npm run lint` passes on the repository.
5. `npm test` runs `src/core/smoke.test.ts` and passes.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing check outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test or a lint rule to hide a failure.
- No Hebrew characters in any file this task writes (DEC-03).
- No dependency that calls an AI service or a paid API (DEC-04).
- Do not commit; the harness owns commits.
