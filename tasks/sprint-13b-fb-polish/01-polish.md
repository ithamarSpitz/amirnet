---
id: S13b-T1
stage: 1
model_class: hard_worker
timeout_minutes: 120
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/screens/Today.tsx
  - src/screens/today.test.tsx
  - src/styles/today.css
  - src/locales/he/today.json
  - src/screens/Journal.tsx
  - src/screens/Journal.test.tsx
  - src/styles/journal.css
  - src/locales/he/journal.json
context:
  - architecture
  - decisions
  - docs/spec/07-screens-and-ui-states.md
  - docs/design/README.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
  - npm run build
---

# Goal

Polish the S13 redesign after the operator compared the deployed build with the
references (DEC-35 item 02): readable stats on Today, a short missing-words list in the
Journal, and the mobile order of the Today cards.

## Background

S13 (deployed at ca84f10) restyled Today (`src/screens/Today.tsx`, `src/styles/today.css`)
and the Journal (`src/screens/Journal.tsx`, `src/styles/journal.css`). References:
`/home/ubuntu/projects/amirnet-source/feedback-v10/image2.png` (desktop dashboard) and
`image5.png` (mobile); read them, never copy them. Findings from headless screenshots of
the ca84f10 build:
- The tasks stat (`Today.tsx:288-290`, `{doneCount} / {tasks.length}`) renders as
  "16 / 0" in the RTL page, while the ring shows "0/16".
- The minutes stat (`Today.tsx:281`) shows a long sentence (`today.remaining` + number);
  the reference shows a big number with a short unit and the label above.
- For a new learner the Journal's active country lists every missing sense (164 in the
  real pack), each with the full `journal.missing.no_evidence` sentence, and lemmas with
  two senses appear twice (`Journal.tsx:150-175`).
- In the single-column layout (outside `@media (min-width: 901px)`, `today.css:151-179`)
  the guide card comes before the stat cards, and the hero
  illustration is hidden under 600px (`today.css:187-205`).

## Decisions (do not reopen)

1. Tasks stat: the "done / total" text is isolated as left-to-right, e.g.
   `<bdi dir="ltr">{doneCount} / {tasks.length}</bdi>` (or a span with `dir="ltr"`), so it
   reads "0 / 16" visually. The next-goal ring stays exactly as it is.
2. Minutes stat: the label `today.stat.minutes` stays above; the value is a big number
   with a short unit, `<number> <unit>`, the unit a new key `today.stat.minutesUnit`
   (the short Hebrew abbreviation for minutes, as in the reference). The progress bar
   stays. `today.remaining` is no longer rendered there; remove the key from `today.json`
   only if nothing else uses it. Update `today.test.tsx:121,170,314` to assert the
   remaining minutes in the new form, with the same meaning (the number equals the
   remaining planned minutes).
3. Journal missing list, for the active country with a pack:
   - Words are grouped by reason. Senses are deduplicated by lemma within a reason
     (one entry per lemma; keep the first sense in the current order; for
     `not_verified` show the earliest non-null next check among that lemma's
     `not_verified` senses, and `journal.nextCheck.unknown` only when all are null).
   - A lemma with any `not_verified` sense appears only in the `not_verified` group;
     it is left out of the `no_evidence` chips and of `notStartedCount`. React keys are
     the first sense id, so no key repeats (`smoke.test.tsx:34-41` fails on any
     `console.error`).
   - `no_evidence` words: one short status line with the count of distinct lemmas (new
     key `journal.missing.notStartedCount` with `{n}`), followed by the lemmas as
     compact chips (`<span lang="en">`), without repeating the sentence per word.
   - `not_verified` words keep one row each with the lemma, `journal.missing.not_verified`
     and the next check, keeping `data-testid="missing-<unit>"` and
     `data-testid="next-check-<unit>"` on the row of the lemma's first sense.
   - Non-word units (grammar, skills, story) keep their current row and text.
   - At most 12 words are shown at first (`not_verified` first, then `no_evidence`); if
     there are more, a `<button aria-expanded>` "show all (N)" (new key
     `journal.missing.showAll` with `{n}`, N = distinct missing lemmas) reveals the rest
     and then reads "show less" (new key `journal.missing.showLess`). N is the number of
     lemmas in both groups together. Words past the first 12 are not rendered while
     collapsed (no element, no test ids); after expanding they render with the same
     markup and test ids. The `notStartedCount` line always shows the full count when
     there is at least one `no_evidence` lemma, even if none of its chips are shown yet.
     Tests count words with `[lang="en"]` inside `country-<id>`.
   - The conditions bar and `journal.conditions.wordsValue` keep counting senses
     (unchanged, `Journal.tsx:107-112`, `Journal.test.tsx:156-165`); only the missing
     list counts lemmas.
   - Update `Journal.test.tsx:54-71` (assertions at 64-70) to the new markup with the same meaning (all
     missing lemmas of the fixture are listed once each, with the not-started count);
     `Journal.test.tsx:95` keeps working through the kept test ids.
4. Today at 900px and narrower (wherever the single-column layout applies, i.e. outside
   `@media (min-width: 901px)`): the stat cards come before the guide card (CSS order
   or grid areas; the DOM order may stay). The hero illustration stays visible under
   600px, scaled down (about a third of the hero width, beside or under the text) with
   no horizontal scroll at 320px.
5. New Hebrew strings only in `today.json` (keys starting `today.`) and
   `journal.json` (keys starting `journal.`). No other files.

## Acceptance criteria

1. New tests: the tasks stat value is inside a `dir="ltr"` element (or `bdi`) with
   "0 / N"; the minutes value shows the number and `today.stat.minutesUnit`; a Journal
   fixture with more than 12 missing lemmas, one lemma with two senses and one lemma with
   a `not_verified` and a `no_evidence` sense shows each lemma once (the mixed one only in
   the `not_verified` group), 12 at first, the toggle with the right N, all after one click and
   `aria-expanded` switching; the not-started count line.
2. `src/smoke.test.tsx` and `src/App.test.tsx` pass unchanged; all other existing tests
   pass with the same meaning.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew`,
   `npm run build` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- Hebrew only in `src/locales/he/**`. Never weaken a test.
- Do not commit; the harness owns commits.
