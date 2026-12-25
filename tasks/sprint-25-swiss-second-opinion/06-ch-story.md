---
id: S25-T6
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/countries/switzerland/story.json
  - content/countries/switzerland/he/story.json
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

Act on a second-opinion review of the Switzerland story: fix every finding that holds and reject the
others with a reason, so a fresh re-sweep passes the unit.

## Background

On 2026-12-25 a fresh Claude session swept every item of the Switzerland story (`content/countries/switzerland/story.json` and
`content/countries/switzerland/he/story.json`), including items in `excluded_by_review`. The reviewer is strict, and some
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

## Findings (14)

   - `opening`: "tied with a faded chain of string" is unnatural English, since string is not a chain; also "faded" appears twice in two sentences ("faded chain", "name has long faded")
   - `opening`: "I read slowly, the way a friendly guide would" is an unnatural comparison, because a guide's way of reading isn't a recognisable image
   - `ch-c1`: "I held the secure frame of my bag" is unnatural English; "secure frame" isn't an idiomatic description of a bag
   - `ch-c1`: "I entirely forgot the long ride" is unnatural word order and collocation; "completely forgot about" would be the natural phrasing
   - `ch-c2`: "gave me a calm appearance in the market" is unnatural, and the market is mentioned out of nowhere because no market was introduced in the village (one street, church, school)
   - `ch-c3`: "he worked seriously with a tiny instrument" misuses "seriously"; the context calls for "carefully" or "intently"
   - `ch-c3`: "smelled of soft oil" is an unnatural collocation, because a smell can't be "soft" oil
   - `ch-c4`: "a graph that denoted the impact of the glacier" misuses "denote"; a graph shows or depicts, it does not denote
   - `ch-c4`: "Each aspect of the display was published in a small book" is unnatural; aspects of a display are described in a book, not published
   - `ch-c4`: "The authority of the exhibit impressed me" is unnatural English, as an exhibit doesn't have "authority" in this sense
   - `summary`: "The train carried me west across a bridge" contradicts ch-c1, where the train crossed the border and the narrator then walked west across the bridge on foot
   - `summary`: "the watchmaker showed me that a unique instrument needs patience" contradicts ch-c3, where the watches were unique and the instrument was just his tool; he relied on patience to succeed
   - `summary`: "the village taught me to rely on warm boots" doesn't match ch-c2, where the lesson came from the cold and the coat's protection; the boots were only rented on the innkeeper's advice
   - `summary`: "written into my saved journal page" is unnatural, app-like wording that breaks the journal narrative; a single "page" also conflicts with the many pages read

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
