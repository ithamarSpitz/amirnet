---
id: S08-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/App.tsx
  - src/App.test.tsx
  - src/content/countryPack.ts
  - src/content/countryPack.test.ts
  - src/content/route.ts
  - src/content/route.test.ts
  - src/screens/Journal.tsx
  - src/screens/Journal.test.tsx
  - content/countries/england/story.json
  - content/countries/england/he/story.json
context:
  - architecture
  - decisions
  - docs/spec/03-learner-journey-and-planning.md
  - docs/spec/05-algorithms.md
  - docs/spec/06-game-world.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

The app serves every country on the route whose content passed review, not only
Switzerland, so England's batches reach the learner once they pass review and the learner
has unlocked England.

## Background

DEC-07: four countries in this order: Switzerland, England, Italy, Japan.
`src/App.tsx` loads one pack, `loadCountryPack("switzerland", …)`, and passes it to
Today (sense ids), Play, Dictionary, Notebook and Diagnosis. `src/screens/Journal.tsx`
already holds the route (`ROUTE`) and opens country *i* when an unlock record exists for
country *i−1* (`store.listUnlocks()`). Spec 03 and 05: a country is never unlocked on time
alone; unlock history is append-only; words of earlier countries stay in practice
(forgotten words return to mandatory practice without re-locking).

## Decisions (do not reopen)

1. New module `src/content/route.ts` exports `ROUTE` (moved from Journal, which imports
   it) and `openCountries(unlocks)`: the route prefix of open countries (Switzerland
   always; each next country when an unlock record exists for the one before it).
2. `loadCountryPack` is called for every country in `ROUTE`; a country with no file, or
   no visible batch (review gating and DEC-32 exclusions unchanged), yields no pack.
3. The app combines the packs of the open countries that have one into the pack it
   passes to Today, Play, Dictionary, Notebook and Diagnosis: senses and exercises are
   the union (ids are already unique per country); Journal receives every loaded pack
   keyed by country id. The sample-pack fallback is unchanged and is used only when no
   country pack loads.
4. Unlock records are read once when the signed-in shell loads and again after an unlock
   is recorded; until they load, only Switzerland is open.
5. `content/countries/england/story.json` and `he/story.json`: a placeholder story for
   England (`countryId` `"england"`, `version` 1, `review_status`
   `"pending_cross_provider"`, `chapters: []`, empty opening), the same shape as
   Switzerland's placeholder in S05-T2. It must not make England visible.
6. `countryPackProblems(countryId)` runs in tests for every country directory that
   exists under `content/countries/` (today Switzerland and England), not only
   Switzerland.
7. Tests: `openCountries` (none, one, two unlock records; a record for a later country
   alone opens nothing extra); the combined pack (a passed England batch is served only
   when England is open; a pending one never); Journal still shows the route.

## Acceptance criteria

1. Decisions 1–7 hold and are tested.
2. With today's content the app behaves exactly as before (England has no visible batch).
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Do not commit; the harness owns commits.
