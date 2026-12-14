---
id: S07D2-T1
stage: 1
model_class: hard_worker
timeout_minutes: 90
review: true
allow_protected: false
depends_on: []
allowed_paths:
  - content/simulations/bank-v1.json
  - content/simulations/he/bank-v1.json
context:
  - architecture
  - decisions
  - docs/spec/08-simulations-and-readiness.md
environment: null
verification:
  - npm run lint
  - npm run typecheck
  - npm test
  - npm run check:hebrew
---

# Goal

Every question of `bank-v1` passes an uncapped cross-provider sweep, so the Simulation
screen can offer a full fresh run (under DEC-33, 5 sentence-completion sections are held back today: sim-sc-l1-2, sim-sc-l2-1, sim-sc-l2-3, sim-sc-l3-2 and sim-sc-l3-3; fix their questions first).

## Background

DEC-32: a section with any flagged question is excluded (`excluded_by_review`). The second
uncapped Codex sweep (2026-12-14) after sprint 07d flagged 22 questions in 13 of the 18 sections. The
original briefs still apply: `tasks/sprint-07-simulations/02-sim-bank-content.md`,
`tasks/sprint-07b-review-fixes/07-fix-bank-v1.md` and
`tasks/sprint-07c-exclusion-fixes/07-fix-bank-v1.md`.

## Decisions (do not reopen)

1. Questions to fix (22), with the finding (third sweep, 2026-12-14):
   - `sim-sc-l1-1-q4`: “Is learning to read” is unrelated to drawing ability, and the Hebrew feedback wrongly treats disliking drawings as incompatible with drawing well.
   - `sim-sc-l1-2-q1`: “Water” and “snow” are implausible distractors because a lake already consists of water and freezing does not turn it into snow.
   - `sim-sc-l1-2-q3`: All three distractors pair tomorrow’s possible rain with a consequence in the present or past, producing incoherent timelines.
   - `sim-sc-l1-2-q4`: Rain can rinse someone clean, so “clean” is a defensible completion that the Hebrew feedback wrongly rules out.
   - `sim-sc-l1-3-q3`: The Hebrew feedback wrongly assumes that postponing homework before dinner would prevent it from being ready for class.
   - `sim-rs-l1-1-q3`: The Hebrew feedback says the “although” option reverses a contrast, but that option introduces a contrast in place of the original cause.
   - `sim-sc-l2-1-q1`: The Hebrew feedback wrongly says extending the visit contradicts delaying it. A visit can start later and last longer.
   - `sim-sc-l2-1-q3`: “Reviewed” also fits because the company could review its prices with the stated aim of making its products more affordable.
   - `sim-sc-l2-1-q4`: “However” also fits if asking a friend for help is presented as a way around the initial obstacle.
   - `sim-sc-l2-2-q2`: “Pack” also fits because packing valuables in secure compartments can help prevent theft at busy stations.
   - `sim-sc-l2-3-q2`: The Hebrew feedback wrongly says applying for a job after retirement contradicts the stated employment history.
   - `sim-sc-l2-3-q3`: “Inspection” is a defensible completion because a bridge inspection can be completed after the building work.
   - `sim-sc-l2-3-q4`: The Hebrew feedback assumes dessert can only be served after an order. Pre-plated desserts could go unrequested and come back untouched, making “ordered” defensible.
   - `sim-rs-l2-1-q3`: The Hebrew feedback says all distractors reverse the exemption, but option C removes it entirely.
   - `sim-rs-l2-2-q2`: “It” can refer to either phone, making both options B and C defensible.
   - `sim-sc-l3-1-q1`: The Hebrew feedback wrongly says proof or demonstration requires collected data. A theoretical calculation could establish the projected cost reduction.
   - `sim-sc-l3-2-q2`: “Enthusiasm” also fits if “eventually” signals that approval took longer than the initial enthusiasm led people to expect.
   - `sim-sc-l3-2-q3`: The Hebrew feedback groups “ignores” with verbs that blur or erase a distinction, although ignoring a distinction leaves it intact.
   - `sim-sc-l3-3-q1`: “Unrelated” is an incomplete distractor in context because the item supplies nothing for the theory to be unrelated to.
   - `sim-sc-l3-3-q2`: “Concealed” is an implausible distractor because the past perfect places the action before the collapse, while the consequences occurred afterward.
   - `sim-sc-l3-3-q3`: “Largely indifferent” is also possible because the groups for and against the tax could be equally small.
   - `sim-rs-l3-2-q1`: The Hebrew feedback misses that option A changes the labor shortage to an abundance of workers and presents the earlier expansion as fact.
2. How to fix:
   - A distractor that is ungrammatical or implausible: replace it with a grammatical,
     plausible option that is clearly wrong in context.
   - Two defensible answers: change the stem or the options so exactly one is right.
   - A passage claim that is factually wrong: correct the passage and any question or
     explanation that depends on it.
   - A key or explanation that overstates the text: align it with what the text says.
   - A wrong Hebrew explanation: correct it to match the English exactly.
   - A finding that relies on a regional variant (for example American "come in Monday"):
     change the item so no common variant makes a second answer correct.
3. Then audit every other question in the bank against the same rules and fix what you
   find: the next sweep checks all 69 questions, and any flag hides its whole section.
4. Never delete or rename a section or question id. Keep section types, levels and
   question counts. Leave `review_status` and `excluded_by_review` unchanged; the next
   sweep rewrites the list.

## Acceptance criteria

1. Every listed question is fixed; the report lists any that could not be, with the reason.
2. `npm run lint`, `npm run typecheck`, `npm test` and `npm run check:hebrew` pass.

## Rules

- Change only the files in `allowed_paths`. If work or a required fix falls outside
  `allowed_paths`, stop and report it.
- If an existing test outside `allowed_paths` fails and cannot be fixed within scope,
  stop and report it. Never weaken a test to hide a regression.
- Hebrew only in `content/**/he/**` and `src/locales/he/**`.
- Do not commit; the harness owns commits.
