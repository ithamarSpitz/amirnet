---
id: S24-T10
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/england/story.json
  - content/countries/england/he/story.json
context:
  - architecture
  - decisions
  - docs/spec/04-content-and-quality.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Act on a second-opinion review of the England story: fix every finding that holds and reject the
others with a reason, so a fresh re-sweep passes the unit.

## Background

On 2026-12-25 a Codex session swept every item of the England story (`content/countries/england/story.json` and
`content/countries/england/he/story.json`), including items in `excluded_by_review`. Codex is strict, and some
findings are wrong or are style preferences. In the list, `[Hebrew text]` stands for
Hebrew that was quoted in the finding; read the Hebrew file for the actual text.

## Decisions (do not reopen)

1. Judge each finding against the content:
   - FIX it if it holds: a wrong key; a second defensible answer, or none; a typed item
     where another answer equally fits; an absurd distractor that gives the answer
     away; an English error or unnatural English; a wrong or misleading Hebrew text; an
     evidence span that does not prove the key; an inconsistency inside a story.
   - REJECT it if it does not hold, or if it is only a style preference.
   - A distractor is meant to be wrong; being wrong or unlikely is not a fault.
   - When in doubt, fix: a clearer item never hurts.
2. How to fix: correct the English or the Hebrew at that location with the smallest
   natural change. Keep the plot, the names and every target word in the story. A
   Hebrew sentence must match its English sentence.
3. Change only the locations listed below, and keep every id. Do not change any other item.
   Leave `review_status` and `excluded_by_review` exactly as they are.

## Findings (7)

   - `en-c2`: “Gave me clear instruction” is unnatural for a specific directive; use “gave me a clear instruction” or “gave me clear instructions.”
   - `en-c2`: “His voice was constant and calm” uses “constant” unnaturally to describe a steady tone of voice.
   - `en-c2`: “I surely felt that I had found” is unnatural in this context; “I felt sure that I had found” expresses the intended certainty.
   - `en-c3`: “Though the sky stayed grey” implies an unexplained contrast between the boatman joking about the weather and the sky remaining grey.
   - `en-c3`: “Neighborhood” uses American spelling alongside British “harbour” in the same passage and British spelling throughout the journal.
   - `en-c4`: “One pathway of goods across the sea” is an unnatural expression for a maritime trade route.
   - `en-c4`: “I copied the notes carefully” refers to notes that have never been introduced, leaving their identity and relevance to the whole journey unclear.

## Acceptance criteria

1. Every finding is either fixed or rejected. The report has a table with one line per
   finding: `<location> | FIX or REJECT | what you changed, or why you rejected it`.
2. `git diff` touches only the listed locations.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If a required fix falls outside them, stop
  and report it.
- Never weaken a test.
- Hebrew goes only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
