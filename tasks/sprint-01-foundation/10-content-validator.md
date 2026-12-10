---
id: S01-T10
stage: 3
model_class: worker
timeout_minutes: 35
review: true
allow_protected: false
depends_on:
  - S01-T2
allowed_paths:
  - src/content/schema.ts
  - src/content/validate.ts
  - src/content/validate.test.ts
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
  - docs/spec/13-content-feasibility-plan.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

`validateContent(pack)` in `src/content/validate.ts` rejects a content pack that would
let a learner meet an unusable or unlicensed item, and accepts a well-formed one.

## Background

All content is authored at build time and must pass deterministic validation before
release (DEC-11, DEC-12, DEC-14 in `docs/decisions.md`; FR-016 in
`specs/001-amirnet-learning-app/spec.md`). The spec requires: a stable id per item; every
item linked to the senses it actually checks; independent item families (two questions
from the same family are not two evidences); licence and source recorded for every
asset; release blocked by missing mandatory content, a non-unique key, an unclear
licence or too few distinct contexts (`docs/spec/04-content-and-quality.md` §4.4,
`docs/spec/13-content-feasibility-plan.md` §13.3–§13.4). English item text is English;
Hebrew glosses live in separate `he` resource files, so an item's English fields must not
contain Hebrew. The minimum number of families per sense is a professional parameter;
v1 starts at 8 (B04 sensitivity table) and the validator takes it as an option.

## Decisions (do not reopen)

1. `src/content/schema.ts` exports `type ContentItem = { id: string; version: number;
   familyId: string; senseIds: string[]; evidenceType: "recall" | "comprehension";
   prompt: string; acceptedAnswers: string[]; licence: { source: string; licence:
   string; attribution: string } }` and `type ContentPack = { packId: string;
   mandatorySenseIds: string[]; items: ContentItem[] }`.
2. `validateContent(pack: ContentPack, options: { minFamiliesPerSenseAndType: number }):
   { code: string; itemId?: string; senseId?: string; message: string }[]` returns every
   problem found (never stops at the first). Codes, exactly:
   - `duplicate_item_id`, `empty_prompt`, `no_accepted_answers`, `no_senses`,
     `missing_licence` (any licence field empty), `bad_version` (not a positive
     integer);
   - `hebrew_in_item` when `prompt` or any accepted answer contains
     `/\p{Script=Hebrew}/u`;
   - `unknown_sense` when an item names a sense not in `mandatorySenseIds`;
   - `too_few_families` for each mandatory sense and evidence type with fewer distinct
     `familyId` values than the option (`senseId` set, message names the type and
     counts);
   - `family_spans_types` when one `familyId` is used for both evidence types.
3. An empty result means the pack is valid. Results are sorted by `code`, then `itemId`
   or `senseId`.
4. Pure functions, no file I/O; loading JSON files from disk comes in a later sprint.
5. Details: a string counts as empty when `trim()` is empty (prompt, answers and
   licence fields). `duplicate_item_id` is one problem per duplicated id;
   `family_spans_types` is one problem per family (`itemId` unset, message names the
   family). `no_accepted_answers` when the array has no non-blank answer (blank
   entries alongside a real one are ignored). Only items with no item-level problems
   count toward `too_few_families`; `unknown_sense` is one problem per item and
   unknown sense (`itemId` and `senseId` both set); family-level `family_spans_types` does not exclude
   them.

## Acceptance criteria

1. `src/content/validate.test.ts`: a pack with two mandatory senses, each with 8 distinct
   families for both `recall` and `comprehension`, all fields filled, returns `[]`.
2. Removing one family for one sense and type gives exactly one `too_few_families`
   problem naming that sense.
3. Two items with the same id give `duplicate_item_id`; an item with an empty
   `licence.attribution` gives `missing_licence`.
4. An item whose accepted answer contains a Hebrew character (built from a code point,
   e.g. `String.fromCodePoint(0x05e9)`) gives `hebrew_in_item`.
5. An item naming a sense outside the pack gives `unknown_sense`, and one family used for
   both types gives `family_spans_types`.
6. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- No literal Hebrew characters in any file this task writes; no new dependencies.
- Do not commit; the harness owns commits.
