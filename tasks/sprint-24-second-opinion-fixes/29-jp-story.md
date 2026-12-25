---
id: S24-T29
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/japan/story.json
  - content/countries/japan/he/story.json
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

Act on a second-opinion review of the Japan story: fix every finding that holds and reject the
others with a reason, so a fresh re-sweep passes the unit.

## Background

On 2026-12-25 a Codex session swept every item of the Japan story (`content/countries/japan/story.json` and
`content/countries/japan/he/story.json`), including items in `excluded_by_review`. Codex is strict, and some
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

## Findings (10)

   - `opening`: “Keep up a steady discipline” is unnatural English for maintaining a regular reading habit.
   - `jp-c1`: “The maximum speed turned the fields into a blur” awkwardly attributes the effect to the train’s speed limit rather than its actual speed.
   - `jp-c1`: “A lucky seat by the window” incorrectly suggests that the seat itself was lucky when the narrator was fortunate to get it.
   - `jp-c1`: “The passage along the platform was cold” is an unnatural way to describe walking along a cold platform.
   - `jp-c2`: The Hebrew chapter title and all 15 station labels refer to a garden library (“[Hebrew text]”), although the English associates the garden with the narrator’s accommodation and the library with the monk.
   - `jp-c3`: The Hebrew chapter title and all 25 station labels refer to multiple springs (“[Hebrew text]”), whereas the passage and summary describe a single hot spring.
   - `jp-c4`: “Gave her careful estimation of the age” is unidiomatic for providing an estimate of each object’s age.
   - `jp-c4`: “Visitors of diverse ages” is an unnatural expression for visitors of various ages.
   - `jp-c4`: “Walked through the halls simultaneously” unnaturally suggests synchronized movement without any relevant timing relationship.
   - `summary`: “Your effort deserves a rest” assigns the need for rest to the effort instead of the reader.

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
