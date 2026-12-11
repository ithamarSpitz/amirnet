---
id: S05-T2
stage: 2
model_class: hard_worker
timeout_minutes: 60
review: true
allow_protected: false
depends_on:
  - S05-T1
allowed_paths:
  - src/content/countryPack.ts
  - src/content/countryPack.test.ts
  - src/App.tsx
  - content/countries/switzerland/story.json
  - content/countries/switzerland/he/story.json
  - src/vite-env.d.ts
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run build
  - npm run check:hebrew
---

# Goal

Country content can be written as separate reviewed batches. The app loads only the
batches that passed review, and falls back to the sample pack when none has.

## Background

DEC-29 and DEC-30 in `docs/decisions.md`. The app uses one pack shape, `SamplePack`
from `src/content/samplePack.ts` (senses with Hebrew glosses, rules, stations,
exercises and per-option explanations). `packProblems(pack)` checks it: unique ids, at
least three exercise families per sense, recall and comprehension evidence, and
explanations for every choice option. `src/App.tsx` builds the pack with
`loadSamplePack()`. Later tasks in this sprint write six Switzerland batches and the
story. DEC-03: Hebrew only in `content/**/he/**` and `src/locales/he/**`.

## Decisions (do not reopen)

0. Paths written with `<country>`, `<batchId>` or `*` below are formats for later tasks, not files to create here. New files: `src/content/countryPack.ts`, `src/content/countryPack.test.ts`,
   `content/countries/switzerland/story.json` and
   `content/countries/switzerland/he/story.json`. `src/vite-env.d.ts` may be created or
   extended to type `VITE_SHOW_PENDING_CONTENT`.
1. Batch files: `content/countries/<country>/batches/<batchId>.json` with `batchId`,
   `countryId`, `version`, `review_status` (`"pending_cross_provider" | "passed" |
   "rejected"`), `source` (`{ list: "NGSL 1.2" | "NAWL 1.2"; ranks: [first, last] }`),
   `coverage` (one entry per source rank: `{ rank, lemma, status: "included",
   senseIds }` or `{ rank, lemma, status: "excluded", reason }`), `senses`, `rules` and
   `exercises` in the `SamplePack` main-file shapes. Hebrew partner file
   `content/countries/<country>/he/<batchId>.json`: `title`, `glosses`, `rules`,
   `explanations` in the sample pack's Hebrew shapes.
2. Story file `content/countries/<country>/story.json`: `countryId`, `version`,
   `review_status`, `opening` (English passage), `chapters` (`{ id, batchIds, passage,
   stations: { id, exerciseIds }[] }`), `summary` (English passage). Hebrew partner
   `content/countries/<country>/he/story.json`: `chapters` and `stations` titles by id. This task writes a
   placeholder story for Switzerland with `chapters: []`, empty passages and
   `review_status: "pending_cross_provider"`; S05-T9 writes the real one.
3. `src/content/countryPack.ts` exports `loadCountryPack(countryId, { includePending
   }): SamplePack | null` and `countryPackProblems(countryId): string[]`, using
   `import.meta.glob` (eager) over `content/countries/*/batches/*.json`, the `he`
   partners and the story files. Visible batches are those with `review_status ===
   "passed"`, or every batch when `includePending`. Stations come from the story's
   chapters, keeping only visible exercises. Each visible batch whose exercises are in no
   story station gets one station with id `<batchId>` and the batch's Hebrew `title`. It
   returns `null` when no batch is visible.
4. `countryPackProblems` loads with `includePending: true` and returns `packProblems`
   plus these checks:
   - `review_status` is valid in every batch and story;
   - every batch has a Hebrew partner;
   - `coverage` has exactly one entry per rank in `source.ranks`, and each lemma matches
     the source CSV in `content/sources/` (import it with `?raw`);
   - every included sense id exists in the batch;
   - every story `batchIds` and `exerciseIds` entry exists;
   - ids are unique across batches.
5. `src/App.tsx`: `pack = loadCountryPack("switzerland", { includePending:
   import.meta.env.VITE_SHOW_PENDING_CONTENT === "true" }) ?? loadSamplePack()`. No
   other App change.
6. Brief-check answers: a batch id `story` is a problem; the merged pack's `packId` is
   `country-<countryId>` and App keeps passing the packs map to Journal as today; a
   story station with no visible exercise is dropped; also check that each file's
   `countryId` matches its folder and that `version` is a positive integer; no checks on
   passages or titles (the placeholder story has none); ids are checked for uniqueness
   per kind only, as `packProblems` does.

## Acceptance criteria

1. `countryPack.test.ts` mocks the glob inputs with `vi.mock` or uses pure helpers that
   take the file maps as arguments. A pending batch is hidden by default and shown with
   `includePending`, and a passed batch is always shown.
2. With no visible batch the loader returns `null`, and App falls back to the sample
   pack.
3. Each of these makes `countryPackProblems` report a problem: a coverage gap or
   duplicate rank, a lemma that does not match the CSV, a missing Hebrew partner, or a
   bad `review_status`.
4. `countryPackProblems("switzerland")` is empty on the real repository (placeholder
   story, no batches yet), and that check is a test.
5. `npm run build` passes and `npm run check:hebrew` passes.
6. `npm run lint`, `npm run typecheck` and `npm test` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No new dependencies. Hebrew only in `content/countries/*/he/**`.
- Do not commit; the harness owns commits.
