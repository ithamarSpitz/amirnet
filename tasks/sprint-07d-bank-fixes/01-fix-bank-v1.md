---
id: S07D-T1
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
screen can offer a full fresh run (all 18 sections are held back today).

## Background

DEC-32: a section with any flagged question is excluded (`excluded_by_review`). The second
uncapped Codex sweep (2026-12-14) flagged 49 questions across all 18 sections. The
original briefs still apply: `tasks/sprint-07-simulations/02-sim-bank-content.md`,
`tasks/sprint-07b-review-fixes/07-fix-bank-v1.md` and
`tasks/sprint-07c-exclusion-fixes/07-fix-bank-v1.md`.

## Decisions (do not reopen)

1. Questions to fix (49), with the finding:
   - `sim-sc-l1-1-q1`: “Kept a taxi home” and “held a taxi home” are implausible ways to describe the ride.
   - `sim-sc-l1-1-q2`: “Come in Monday” is natural in American English, giving a second defensible answer.
   - `sim-sc-l1-1-q3`: “Since ten years” and “from ten years” are ungrammatical duration phrases in this sentence.
   - `sim-sc-l1-1-q4`: “Good of drawing” and “good to drawing” are ungrammatical in this construction.
   - `sim-sc-l1-2-q1`: The Hebrew feedback incorrectly glosses “steam” as heat.
   - `sim-sc-l1-2-q3`: “Were stay,” “has stay,” and “had stay” are all ungrammatical verb sequences.
   - `sim-sc-l1-2-q4`: “Tall” and “lazy” are implausible consequences of forgetting an umbrella and getting caught in the rain.
   - `sim-sc-l1-3-q1`: Asking someone to “forget the route to the station on this map” is implausible for a lost speaker seeking directions.
   - `sim-sc-l1-3-q2`: “Too lot people” and “too much people” are ungrammatical with the plural count noun “people.”
   - `sim-sc-l1-3-q3`: “Plays her homework” is an implausible collocation, and the Hebrew feedback wrongly claims that “every day” requires the simple present.
   - `sim-sc-l1-3-q4`: “Dark” is an implausible distractor because waiting for the soup to cool would leave the supposed problem with its color unresolved.
   - `sim-rd-l1-1-q1`: The passage incorrectly says the queen lays all the eggs. Worker honey bees can also lay eggs.
   - `sim-rd-l1-1-q2`: The passage incorrectly says the queen lays all the eggs, and the distractor about worker bees selling honey to people is implausible.
   - `sim-rd-l1-1-q3`: The passage incorrectly says the queen lays all the eggs. Worker honey bees can also lay eggs.
   - `sim-rd-l1-1-q4`: The passage incorrectly says the queen lays all the eggs. Worker honey bees can also lay eggs.
   - `sim-rd-l1-1-q5`: The passage incorrectly says the queen lays all the eggs. Worker honey bees can also lay eggs.
   - `sim-rs-l1-1-q1`: The key assumes every arrival was late and broadens “in the class” to anyone who came to the class.
   - `sim-rs-l1-1-q3`: “It rained heavily because we stayed indoors” assigns the weather an implausible cause.
   - `sim-rs-l1-2-q3`: The distractor claiming that arriving before the film started caused the bus to be late assigns the lateness an implausible cause.
   - `sim-sc-l2-1-q1`: “Measure our visit” is implausible, and “shorten our visit” is defensible because the group could both shorten and reschedule it.
   - `sim-sc-l2-1-q3`: “Shared its prices” is also defensible because a company could publish its prices in response to losing customers.
   - `sim-sc-l2-1-q4`: “Unless” is also defensible if asking a friend for help is the only way he can get enough money for the ticket.
   - `sim-sc-l2-2-q2`: “Celebrate their bags” is an implausible action for tourists responding to a theft warning.
   - `sim-sc-l2-2-q3`: “Pressure” and “quantity” are implausible descriptions of a gap between cities measured in kilometres.
   - `sim-sc-l2-2-q4`: “Wander the instructions” is ungrammatical in the intended sense, and “invite the instructions” is implausible.
   - `sim-sc-l2-3-q2`: “Works,” “will work,” and “has worked” are incompatible with the completed past endpoint “until he retired.”
   - `sim-sc-l2-3-q3`: “Conversation of the old bridge” is an implausible description of the work being completed.
   - `sim-sc-l2-3-q4`: “Joined the dessert” and “wore the dessert” are implausible descriptions of guests’ actions at the meal.
   - `sim-rd-l2-1-q2`: Keeping the staircase clean is an implausible reason for trimming the lamp wick.
   - `sim-rd-l2-1-q3`: The arrival of dusk and a tower malfunction are implausible things to compare with the cost of paying a keeper.
   - `sim-rd-l2-1-q4`: “Poorly paid and tiring” is an implausible gloss in context because “poorly paid” cannot naturally describe the keepers’ life.
   - `sim-rd-l2-1-q5`: The key claims the boats could not sail in rough seas, but the passage establishes only when they delivered supplies.
   - `sim-rs-l2-1-q2`: The key and feedback equate “few” with “hardly any,” which strengthens a small number of complaints to almost none.
   - `sim-rs-l2-2-q1`: The key and Hebrew feedback turn a comparison with a larger hypothetical harvest into a claim of insufficient rain, and the feedback also says the harvest failed to grow.
   - `sim-sc-l3-1-q1`: “Abolished that” and “accompanied that” cannot introduce the content clause in this sentence.
   - `sim-sc-l3-1-q2`: “Adjacent with” uses the wrong preposition, and findings cannot be “reluctant” in this context.
   - `sim-sc-l3-1-q3`: “Accompany” is also defensible because economists could warn that rising prices might coincide with a recovery.
   - `sim-sc-l3-1-q4`: “A authority” is ungrammatical, and “a priority of the population” cannot denote the group with access to water.
   - `sim-sc-l3-2-q2`: “Ambition” also fits if the plan’s ambitious scope was an obstacle to unanimous approval.
   - `sim-sc-l3-2-q3`: “Pulls a clear distinction” and “paints a clear distinction” are implausible collocations in this sentence.
   - `sim-sc-l3-2-q4`: “Resemble information from several documents” is an implausible description of what historians do.
   - `sim-sc-l3-3-q1`: “Unfriendly” is an implausible description of a theory whose status changes when experimental data prove it.
   - `sim-sc-l3-3-q2`: “Enclosed” is an implausible verb for consequences of a market collapse.
   - `sim-sc-l3-3-q3`: “Public opinion is sharply absorbed” and “sharply combined” are implausible expressions in this context.
   - `sim-sc-l3-3-q4`: “Forgive people toward an answer” and “borrow people toward an answer” are invalid verb constructions.
   - `sim-rd-l3-1-q5`: The key implies a single measure may provide no cooling, although the passage says individual measures cool the air and are insufficient on their own.
   - `sim-rs-l3-1-q1`: The key presupposes that the proposal had objectives. The stem also allows for a proposal with no objectives at all.
   - `sim-rs-l3-1-q2`: The Hebrew feedback treats inadequate knowledge as established, an inference the hypothetical benefit of better information does not establish.
   - `sim-rs-l3-2-q2`: The Hebrew explanation drops both qualifications, “tend to” and “largely,” making the two transport claims categorical.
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
