---
id: S11-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - src/learning/spelling.ts
  - src/learning/spelling.test.ts
context:
  - architecture
  - decisions
  - docs/spec/05-algorithms.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

A pure, deterministic classifier that turns one wrong typed answer into spelling-error
categories, separates one-off typos from possible patterns, and says which pattern
categories a given English word can show at all (DEC-35 item 05).

## Background

DEC-35 item 05: analyse spelling errors across words and days, find recurring patterns
(missing double letters, similar sounds, phonetic spelling, wrong endings), tell typos
apart from repeated patterns, and keep only non-reconstructive error categories long
term. Typed answers are graded in `src/core/grading.ts` (`normalizeAnswer`, exact match
against `acceptedAnswers`). This task adds only the classifier; storage (S11-T2),
analysis (S11-T3), practice (S11-T4) and display (S11-T5) come later.

## Decisions (do not reopen)

1. New module `src/learning/spelling.ts`, no I/O, no randomness, no dependencies.
2. `SPELLING_CATEGORIES` (exported, this exact order and these ids):
   `double_missing`, `double_extra`, `ie_ei`, `vowel`, `silent_letter`,
   `ending_suffix`, `consonant_sound`, `phonetic`, `transposition`, `keyboard_slip`,
   `other`. `PATTERN_CATEGORIES` is the first eight; `transposition`, `keyboard_slip`
   and `other` are never patterns.
3. `classifySpelling(accepted: string[], given: string): SpellingDiagnosis | null`.
   Normalise both sides with `normalizeAnswer`. Return `null` when `given` equals an
   accepted answer. Otherwise compare with the accepted answer at the smallest
   Damerau-Levenshtein distance (ties: first in the list). Return
   `{ kind: "unrelated" }` when the distance is greater than
   `max(2, floor(0.4 * target length))`, or `given` is empty; this is a recall failure,
   not a spelling error. Otherwise return
   `{ kind: "spelling", categories: SpellingCategory[], typo: boolean }` with at least
   one category, unique, in `SPELLING_CATEGORIES` order.
4. Categories come from the aligned edit operations, with these rules (first matching
   rule explains an edit; every edit must be explained by some category, else `other`):
   - `double_missing`: the target has a doubled letter and the answer has it once.
   - `double_extra`: the answer doubles a letter that the target has once.
   - `ie_ei`: target `ie` written `ei` or the reverse.
   - `ending_suffix`: target ends in a suffix and the answer ends in a sibling from the
     same set, with the stem before it otherwise matching: {tion, sion, ssion, cian},
     {able, ible}, {ance, ence}, {ant, ent}, {er, or, ar}, {ful, full},
     {ly, ley, lly}, {ary, ery, ory}, {ous, us}, {ise, ize}, {ment, mant}.
   - `silent_letter`: a silent letter left out (or wrongly added) in a known context:
     initial kn, wr, gn, ps, wh; final mb, mn; gh; bt; stle; final silent e after a
     consonant; initial silent h (hour, honest). Implement the contexts as a table.
   - `consonant_sound`: one spelling of a consonant sound replaced by another:
     c/k/ck, c/s, s/z, ph/f, gh/f, g/j, dge/ge/j, ch/tch, x/ks, qu/kw.
   - `vowel`: a vowel letter or vowel group (a, e, i, o, u, y, and digraphs such as
     ea, ee, oo, ou, ai, ay) replaced by another vowel or vowel group, added, or left out,
     when no rule above explains it. A vowel replaced by a consonant is never `vowel`
     (a QWERTY-neighbour consonant is `keyboard_slip`, any other is `other`); a vowel
     replaced by a neighbouring vowel (i/o, u/i, y/u) is `vowel`.
   - `phonetic`: added in addition to the others when at least two different
     sound-based categories (`double_*`, `silent_letter`, `consonant_sound`, `vowel`,
     `ending_suffix`) occur in one answer.
   - `transposition`: two adjacent letters swapped (not `ie`/`ei`).
   - `keyboard_slip`: one letter replaced by, or one extra letter that is, a QWERTY
     neighbour of the intended letter, when no sound rule explains it.
5. `typo` is true only when the answer has exactly one edit and its category is
   `transposition` or `keyboard_slip`. A one-edit answer explained by a sound rule (for
   example a missing double letter) is never a typo.
6. `patternApplies(category: SpellingCategory, word: string): boolean` says whether the
   word gives a chance to make that pattern error. Build it from the same context tables
   the classifier uses, in both directions (a letter left out and a letter wrongly
   added), so that whenever `classifySpelling([word], x)` returns a pattern category c,
   `patternApplies(c, word)` is true. In particular `double_missing` needs a doubled
   letter; `double_extra` applies to any word with a single consonant letter;
   `ie_ei` needs ie or ei; `silent_letter` needs a silent-letter context or a place
   where the table lets a silent letter be wrongly added; `ending_suffix` needs a listed
   suffix; `consonant_sound` needs a listed consonant spelling; `vowel` and `phonetic`
   apply to any word with a vowel letter. Non-pattern categories return false.
7. Nothing in the module logs, stores or returns the learner's answer text.

## Acceptance criteria

1. A table test with at least 40 cases (target, answer, expected result) covering every
   category, the `unrelated` cut-off (both sides of it), multiple accepted answers,
   `null` for a correct answer after normalisation, and the typo rule (one-letter
   transposition and QWERTY slip are typos; a missing double letter is not; two slips
   are not; a vowel replaced by a neighbouring consonant key is a slip, by another vowel
   is `vowel`). Use ordinary English words; nothing from NITE material.
2. Tests for `patternApplies` per category, including false cases, and a consistency
   test over every table case: each pattern category returned for a target makes
   `patternApplies(category, target)` true.
3. Same input, same output: the order of categories is stable.
4. `npm run lint`, `npm run typecheck`, `npm test`, `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`; stop and report if a fix falls outside them.
- No Hebrew anywhere in these files. Never weaken a test.
- Do not commit; the harness owns commits.
