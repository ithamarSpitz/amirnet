---
id: S14g-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/content/grammar.ts
  - src/content/grammar.test.ts
  - src/content/countryPack.ts
  - src/content/countryPack.test.ts
  - src/content/samplePack.ts
  - src/content/samplePack.test.ts
  - src/screens/Notebook.tsx
  - src/screens/reference.test.tsx
  - src/locales/he/reference.json
  - src/smoke.test.tsx
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

Country packs can hold grammar units: rules with examples and grammar exercises, loaded,
validated and filtered by review like vocabulary batches, and shown in the Notebook with a
mastery state (DEC-36).

## Background

DEC-36 in `docs/decisions.md`. Spec §4.2 (`docs/spec/04-content-and-quality.md`): grammar
in dependency order; lesson = short explanation, 2 contrasting examples, focused
practice, mixed practice, delayed check; a grammar notebook with rules, examples and
mastery state. Today the only rules are vocabulary-confusion rules tied to senses
(`rules` in batch files, `countryPack.ts:21`, `samplePack.ts:26`, shown by
`src/screens/Notebook.tsx`), and every exercise needs `senseIds` that are pack senses
(`packProblems`, `samplePack.ts`). Mastery and spaced checks are computed per evidence
unit id by `evaluateSense` (`src/core/mastery.ts`); the database accepts any non-empty
`sense_ids` text array (`supabase/migrations/20261211000200_attempts.sql:15`).

## Decisions (do not reopen)

1. Files: `content/countries/<country>/grammar/<unitId>.json` (English) and the Hebrew
   partner `content/countries/<country>/he/<unitId>.json`. Unit ids are
   `<cc>-g<nn>` (`ch-g01`, `en-g02`). No unit files are added in this task; tests use
   in-memory fixtures (extend `CountryPackFiles` with an optional
   `grammar?: Record<string, unknown>` read as `files.grammar ?? {}`, because
   `App.test.tsx:62-111` builds the type without it; include the new glob in
   `repositoryFiles`; `pathParts` learns the `grammar/` folder).
2. English unit file:
   `{ unitId, countryId, version, review_status, stage, rules, exercises, excluded_by_review? }`
   - `review_status` as batches (`pending_cross_provider` | `passed` | `rejected`);
     `stage` is the §4.2 stage number (1-7).
   - `rules`: `{ id, examples: [string, string] }`; rule ids `<unitId>-<slug>`
     (lower-case ASCII, hyphens). The two examples are correct English sentences that
     contrast the rule's form with the form it is confused with, both used correctly
     (for example "I have lived here since May." and "I lived there in 2019."); never a
     wrong sentence, because games may reuse them (DEC-36).
   - `exercises`: the existing `Exercise` type with `skill: "grammar"`, and
     `senseIds: ["rule:<ruleId>"]` naming exactly one rule of the same unit. Families
     `<ruleId>-f<n>` with one exercise per family, exercise ids `<ruleId>-<n>`. Templates: `cafe`/`archive` choice,
     `word_factory` typed. Evidence types as for words: typed = recall, choice =
     comprehension.
   - `excluded_by_review`: `{ id, finding }` as DEC-32.
3. Hebrew partner: `{ title, rules: { <ruleId>: { title, body } }, explanations }`;
   `explanations` as batches (one Hebrew explanation per option of every choice item).
4. `rule:<ruleId>` is the evidence unit of a grammar rule. It is never a pack sense:
   grammar exercises and rules live in new pack fields, not in `pack.senses`,
   `pack.exercises`, `pack.stations` or `pack.rules`, so the dictionary, the vocabulary
   gate, games, stations and study tasks do not see them. New `SamplePack` fields
   (optional, so the sample pack and existing fixtures stay valid):
   `grammarRules?: { id, unitId, stage, title, body, examples, exerciseIds }[]` and
   `grammarExercises?: Exercise[]`; grammar explanations merge into `explanations`.
5. Review filter (DEC-32 for rules): drop excluded exercises, then hide a rule that has
   fewer than five families, fewer than two choice comprehensions or no typed recall left (a lesson
   uses three families and the spaced checks need two more unseen ones); a unit
   shows only when `review_status` is `passed` (or with `includePending`). Rule order
   in the pack: unit `stage`, then unit id, then rule order in the file.
6. Validation, part of `countryPackProblemsFromFiles` so the existing repository test
   covers both countries: valid status and positive integer version; `countryId` matches
   the folder; Hebrew partner exists with a non-empty title and title/body per rule;
   unit, rule and exercise ids unique across the country (also against batch ids and
   exercise ids); id formats as Decision 2; every exercise has `skill: "grammar"` and
   exactly one `rule:` sense id naming a rule of its unit; every rule has exactly two
   non-empty examples and, before exclusions, at least 6 families with one exercise
   each, at least two typed recalls and at least three choice comprehensions; every choice
   item has explanations for every option; `exerciseProblems` (`core/grading`) passes
   for every exercise; excluded ids exist and have findings; the reviewed-only pack
   passes too.
7. Notebook: a grammar section after the existing rules section listing shown grammar
   rules in pack order: Hebrew title and body, the two examples as English text
   (`lang="en" dir="ltr"`), and the state from `evaluateSense` over the evidence of
   `rule:<id>` (`unseen` when there is none, `learned` when `everVerifiedValid`,
   otherwise `progress`, the same three keys as now). The page shows the empty text
   only when there are neither vocabulary nor grammar rules. The grammar section has
   a heading with the new key `notebook.grammar.title`. New keys only in
   `reference.json` with the `notebook.` prefix. `src/smoke.test.tsx:133-139` accepts
   only `notebook.words` or `notebook.empty`; extend that check to also accept
   `notebook.grammar.title` (same meaning: the Notebook renders), because the reviewed
   pack has no vocabulary rules.

## Acceptance criteria

1. Fixture tests: a valid unit loads with its Hebrew text and examples; a pending unit is
   hidden unless `includePending`; exclusions hide a rule that falls below the minimum;
   each validation rule of Decision 6 reports its problem; grammar ids colliding with
   batch ids are reported; `pack.senses`, `pack.exercises` and `pack.rules` do not change
   when grammar units are added.
2. Notebook tests (in `src/screens/reference.test.tsx`, where the Notebook is tested now): grammar rules render in order with examples and the three states.
3. The repository test of `countryPackProblems` passes for both countries.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**` and `content/**/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
