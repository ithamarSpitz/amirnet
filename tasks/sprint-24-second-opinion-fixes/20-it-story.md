---
id: S24-T20
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/italy/story.json
  - content/countries/italy/he/story.json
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

Act on a second-opinion review of the Italy story: fix every finding that holds and reject the
others with a reason, so a fresh re-sweep passes the unit.

## Background

On 2026-12-25 a Codex session swept every item of the Italy story (`content/countries/italy/story.json` and
`content/countries/italy/he/story.json`), including items in `excluded_by_review`. Codex is strict, and some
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

## Findings (8)

   - `opening`: “Every finished station” is unnatural English for a learning station the reader has completed.
   - `it-c1`: “Waved at the windows” awkwardly makes the windows themselves the recipients of the boy’s greeting.
   - `it-c2`: “Copy one page” has no clear referent because the librarian has shown the traveller a map, with no book or atlas identified.
   - `it-c3`: The baker’s anger about a late delivery does not explain why he knocks on his own door, leaving the incident logically disconnected.
   - `it-c3`: “The producer of the honey” presupposes that particular honey has already been introduced, but none has been mentioned.
   - `it-c3`: “Making it was a habit older than his family” unnaturally describes an inherited craft or tradition as a habit.
   - `it-c4`: “By a patient hand” implies a single copyist, conflicting with the immediately following attribution to many scribes.
   - `it-c4`: “With minimal light, because the room was dim” is an unnatural, circular explanation that states the same condition twice.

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
