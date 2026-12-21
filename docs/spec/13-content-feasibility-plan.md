# 13 — Content pool feasibility plan (research added in 0.8)

Source: SPEC v0.11 §13, §13.1–§13.5 (incl. §13.2.1 B02, §13.2.2 START-WINDOW, B04, and
the original sample content unit). The source list (§13.8) is in part 13b; §13.6–13.7
are in part 13b as well.

## §13.1 What was proven and what was not

- NGSL 1.2 and NAWL 1.2 author pages re-checked: 2,809 and 957 base entries. The authors
  report about 92% coverage of a particular academic corpus for both lists combined.
  NGSL also has a 52-word supplementary list without frequency rank, not in the main
  files.
- A **flemma** unit is not a sense and not necessarily lemma+POS. The lists were not
  imported here, so there is no proven count after merging, sense selection or adding
  phrases. General coverage figures cannot be converted to AmirNet coverage, and
  certainly not to score 134. [V08-S1–S2]
- Nation (2006) discusses a 98% coverage estimate for unaided comprehension based on
  word families and specific corpora; it must not be converted to an NGSL entry count
  or used as an exemption threshold. [V08-S3]
- Spacing and deliberate vocabulary learning research supports deliberate practice and
  retrieval but does not provide a universal minimum of six families or minutes per
  sense. [V08-S4–S6]
- The client's preference — infer from context, get a gloss afterwards, and combine
  games — is kept.
- ILTA and ALTE language-assessment principles guide fitness for purpose, review,
  consistent evidence and item checking; this product is not certified against them.
  An AI model, even one producing seemingly well-formed questions, is not evidence of
  psychometric difficulty, NITE equivalence or assessment fairness. [V08-S7–S9]
- The exam profile is based on public guidance only, absent further permission
  [V08-S10–S11]. Do not use the exam corpus in new calculations.

## §13.2 Two independent budgets: learner time and content-preparation time

**(a) Learner time** starts only when the whole route is ready and the learner can
start. 56 hours to end of January, 218 to the evening of 28 Feb, 404 to the evening of
31 Mar for a 7 Dec 2026 start and no absences; the later the preparation, the lower
the ceiling. Example: a 1 Feb start leaves 162 hours to the evening of 28 Feb or 348 to
the evening of 31 Mar — ceilings before deductions, not forecasts. The learning period
excludes the exam day if the exam is before the study hour. Content-preparation hours
are not learner hours. Actual start and exam dates are still missing; the latest start
date is approved as 26 Dec 2026 (scenarios in Appendix G).

**(b) Preparation budget.** W = unique lexical entries approved for the route, S =
senses actually selected, F = mandatory + reserve independent families. Assumption E:
S = ceil(1.5W), F = 6S, 15% of candidates rejected, so C = ceil(F/0.85) candidate items.
The 15% is not a measured rejection rate. Average total time per candidate (creation,
review, fix/reject) of 3/6/12 minutes, plus 4 minutes per sense for the meaning and
context record, illustration only. **H = (C·t + 4S) / 60.** Two parallel actions by two
people count as accumulated person-hours; AI hours are not human review hours. Do not
re-count review already in t. The assumptions never permit cutting quality control.

| W (scenario, not an approved route) | S | F | C | H @3 min | H @6 min | H @12 min |
|---:|---:|---:|---:|---:|---:|---:|
| 600 | 900 | 5,400 | 6,353 | 378 | 695 | 1,331 |
| 1,200 | 1,800 | 10,800 | 12,706 | 755 | 1,391 | 2,661 |
| 2,400 | 3,600 | 21,600 | 25,412 | 1,511 | 2,781 | 5,322 |
| 3,766 (arithmetic sum of list entries, not a real count) | 5,649 | 33,894 | 39,876 | 2,370 | 4,364 | 8,352 |

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** The person-hour budget below is historical.
> Content is produced as harness batches (a batch of words per brief from NGSL/NAWL),
> written by coder agents and reviewed by an independent reviewer in a separate session (any provider, DEC-38);
> capacity is measured in harness runs, not person-hours.

Rounded to the nearest person-hour. The middle column for 1,200 means about 87 work
days at 16 person-hours/day, or 44 days at 32 person-hours/day, rounded up — an
illustration of vocabulary load only. Not included: grammar, reading, restatement,
listening, writing, diagnosis, story, tests, assets, AI tests, research and
integration. Compute separately for each content type by measurement. 3,766 is not a
binding target; 600 is not an equivalent alternative or a proven exemption basis. Do
not pick a small number to mark feasibility. Any scope reduction or date change is
shown to the client with its consequences and needs approval. Never drop any sense of
a selected word or a required skill.

### §13.2.1 Calendar critical path — B02

- **E:** a DAG of units, evidence, scenes, gates, evaluation queue, asset availability
  and activity windows. Each node `earliest_start = max(availability, predecessors'
  finish + lag)`; schedule within available hours, check maturation, checker
  capacity, debts and exposures.
- The optimistic computation is a lower bound only; the conservative scenario includes
  failure, absence, reserve, waiting and actual activity.
- 24 + 72 = 96 hours minimum per country with a new sense not reachable before it
  opens; 7 such countries ≥ 28 days. If valid diagnostic evidence precedes, compute per
  sense rather than doubling automatically.
- No early unlock, window change or scope reduction without planning and consent where
  required. A morning exam is not a study day.
- Historical scenario table in Appendix E; 26 Dec 2026 approved as latest date but not
  a proven availability date. Appendix G has 36 research scheduling scenarios under
  optimistic assumptions, not a mastery forecast. Every new availability date requires
  recomputation.
- Preparation time: a separate critical path with availability of writers, editors,
  raters, audio, story, QA, fix queues and integration; never add person-hours as if
  all were parallel. If there is no feasible window, show a blocker and date/scope
  options for approval; never promise an exemption.

### §13.2.2 Feasibility gate for 26 Dec 2026 — START-WINDOW

- 9 Dec → 26 Dec is 17 calendar days (16 full days between; availability on the current
  day unknown). 17 full working days is an optimistic envelope, not an approved
  resource.
- 600 entries per §13.2 need about 378/695/1,331 person-hours for vocabulary alone, i.e.
  about 22.2/40.9/78.3 person-hours per day over 17 days. 1,200 entries need about
  44.4/81.8/156.5 person-hours/day. **Without measured throughput and editing capacity
  the date cannot be approved.**
- 1,248 AI decisions at one call each, 200 neurons, 8,000/day budget need 32 quota days,
  longer than the window; even 10,000/day gives 25 days. This rules out this
  combination of assumptions, not every solution. Pre-generating content may use other
  tools already available for free; the use-time checker quota does not necessarily
  limit content creation. Measure preparation, QA, evaluation, infrastructure and
  integration separately.
- Do not open accounts, pay, change reliability thresholds or shorten the route to meet
  the target without approval. If there is no proven way to meet the target, show a
  blocker and a possible date based on evidence; no delivery commitment.

## §13.3 Inventory and consumption, not just item counts

Six families are an E structural minimum, not proven sufficient reserve. Theoretical
sensitivity only: four fresh successes needed, constant independent success
probability p, one family consumed per attempt;
P(fewer than 4 successes in n attempts) = Σ(k=0..3) C(n,k) p^k (1−p)^(n−k). No FSRS,
aid, forgetting, 24/72h timing, evidence types or dependence. Reserve is computed per
evidence type; four recognition questions are not four equivalent proofs.

| p (assumed) | 6 families | 8 | 10 | 12 |
|---:|---:|---:|---:|---:|
| 0.60 | 45.568% | 17.367% | 5.476% | 1.527% |
| 0.80 | 9.888% | 1.041% | 0.086% | 0.006% |
| 0.90 | 1.585% | 0.043% | 0.001% | <0.001% |

- Estimate family consumption by evidence type, sense and difficulty in a pilot,
  including dropout, guessing, disqualification, alternative exercise, device failure
  and lost restore data.
- An inventory manifest per route with 100% of mandatory units reachable under stress
  scenarios defined in advance. Final inventory cannot be guaranteed against infinite
  failures. If inventory burns out after release despite reserve, stop claiming a
  question is fresh and show a content blocker; an exceptional fix with verified
  content is not staged launch.
- Before release, document the stress scenarios in which inventory suffices, including
  early and late exam dates and allowed extra practice. Never convert an exhausted open
  exercise into multiple choice. Initial inventory proposal: count required families
  per evidence, not only a total; calibrated scenario checks before freezing. No
  probability threshold is approved by the client and no lowering of the mastery gate.

**Simulations:** with B available versions per position/level and section 1 medium
only, conservative core inventory is **61B items and 3B reading passages**. B = 20:
1,220 items and 60 passages. If each experimental position (7, 8) gets B alternatives of
all four types with no extra level scale: 2B × (5+4+4+4) = 34B items, 14B recordings
(3 + 4 per type pair per position) and B separate writing tasks. B = 20: 680
experimental items, 280 recordings, 20 writing tasks. B = 25: 1,525 core, 75 passages,
850 experimental, 350 recordings, 25 writing tasks. B is not the number of tests that
will all be consumed, not difficulty calibration and not a delivery commitment. Pooling
sections across positions only if profile, non-exposure and content allow, and a test
of all branches passes. No exponential tree of full tests is needed, but every fresh
branch must be proven possible before start. The earlier size 1,380 wrongly included
levels not needed in section 1.

**B04:** country-level risk with further independence over 90 senses is 1 − (1 − q)^90.
p = 0.8, n = 6/8/10/12 give 99.9915% / 60.9951% / 7.48745% / 0.55823% of at least one
sense not reaching four successes. Not a personal forecast, not a choice of n = 12.
Inventory must be checked by evidence type, exposure group, difficulty, optional
practice, failure, quarantine and version change. Optional practice does not burn
proof reserve. A manifest graph checks cycles, unreachable unit, duplicate family under
another name, missing asset/licence, withdrawn rubric. **Every defect blocks release.**
The combined route model has not been run; Appendix E calculations are no substitute.

## §13.4 Manifest contract and definition of a complete route

Every `release_candidate` route includes: `release_id`, `target_exam_profile`,
`supported_start_and_exam_window`, `country_order`, `required_unit_ids`,
`sense_manifest`, `grammar_manifest`, `skill_gate_manifest`, `story_scene_manifest`,
`asset_manifest`, `assessment_family_inventory`, `simulation_branch_inventory`,
`diagnostic_inventory`, `grader_versions`, `qa_evidence_refs`,
`reserve_policy_version`, `license_manifest`, `reviewers`, `approved_at`,
`known_blockers`.

- Unique ids and locked versions; the content developer approves only a release bundle
  whose units all passed QA gates. A late change removing a mandatory sense needs
  traceability, reason and route fix, not a silent skip.
- Coverage report: every source entry mapped/excluded with reason; every selected sense
  has evidence/contexts; every skill and semantic relation covered per profile; token,
  flemma and sense coverage in a licensed corpus separately. `corpus_holdout` separate
  from the creation bank; split before AI use; never present official AmirNet coverage.
  No arbitrary coverage threshold as a substitute for an exemption target.
- Translation, audio, image, distractors, feedback and key are not approved just
  because a file exists.

**Release criteria:**

1. No missing or unapproved mandatory item in any country, including future ones.
2. No exposed or missing assessment family in the defined scenarios.
3. Rights and recording QA for every asset.
4. A verified open-answer checker for every skill the gate requires.
5. Preparation time and learning time documented and separate.
6. Every blocking inventory risk handled.
7. Zero operating expense, and backup/deletion/push checked by the developer.
8. UX-APP-01 kept, story details and final assets verified, and the relevant window
   closed.

**No partial release.** A professional pilot is not a release to the learner and does
not show readiness of the rest of the route.

## §13.5 Research-country pilot and throughput check (not performed)

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** Editor availability and person-hour throughput
> are no longer gates ("no editors → no readiness date" is removed). "QA is never the
> same AI that wrote the item" stays, as the different-provider reviewer rule.

- Choose a representative pilot country after the scope decision, combining common and
  polysemous senses, abstract concepts, heteronym pronunciation, grammar, reading, open
  restatement, listening and writing per profile; not easy material only. The 60-word
  size is for time comparison only.
- The pilot covers a full country dossier and the whole QA pipeline, not just 10 nice
  samples. It may be original/synthetic content before committing to a route; **do not
  deploy the site.**
- Before starting: available person-hour budget and editor skills, licences, separate
  gold items, consumption rate definition and error types. Do not use the client's
  real answers before privacy approval; do not recruit a rater for her answers without
  her approval.

Per-batch record: `batch_id, item_kind, target_sense_or_skill, candidate_count,
accepted_count, rejected_count, revised_count, human_author_minutes, review1_minutes,
review2_minutes, revision_minutes, audio_qa_minutes, license_minutes,
machine_wall_minutes, blocked_minutes, ai_budget_used, defects_by_kind, reviewer_role,
content_hash`.

- Machine hours separate from person-hours; service waiting separate from work time;
  calendar days separate from person-days.
- Test at least batches differing in difficulty; compute throughput as **new families
  actually approved per person-hour**, not AI output count.
- Pass threshold: complete a country dossier, a full simulation profile on synthetic
  inventory, consumption measurement and resource calculation for the whole route with
  reserve. No editors available → no readiness date. If required time exceeds the
  window, BLOCK, and show date or scope options for approval (not an automatic
  decision).
- Plan a parallel pipeline of writing, language review and licensing, but **QA is never
  the same AI that wrote the item.** Review layers may vary by risk; every mandatory
  item still needs a reliable linguistic check. ILTA/ALTE support review and fit
  evidence, not any throughput rate.

### Original sample content unit (research only, not release-approved)

`decline` (verb) — sense A: go down / decrease; sense B: refuse politely. The noun
`decline` (= decrease/deterioration) would need a separate sense if included. These are
two senses only, not a complete lexical record.

- A: "After the library reduced its opening hours, the number of visitors declined."
- B: "Maya declined the invitation because she had another appointment."
- First meanings are shown after an attempt, not as a prior decision. Synonyms:
  `decrease` for A by context; `refuse` / `turn down` for B by context (not always the
  same politeness); antonyms `increase` / `accept` respectively. No synonym links between
  the senses.

| Item family | Sense A: decrease | Sense B: refuse |
|---|---|---|
| Initial recall | The demand declined over the winter. — What does the verb mean? | He declined our offer. — What does the verb mean? |
| Independent context | Sales fell from 500 to 300 units. Which verb describes what happened? decline / expand / remain / recover | The editor was offered another assignment but chose not to take it. What did she do? declined / accepted / assigned / proposed |
| Delayed check 1 | The water level in the reservoir declined. — Hebrew gloss, no options | The scientist declined to comment on the report. — Hebrew gloss, no options |
| Delayed check 2 | Population growth declined after 2010. — Rephrase in Hebrew the change in growth rate | The hotel manager declined the request for a later checkout. — Rephrase in English keeping the refusal meaning |
| Reserve 1 | The price of copper declined for three months. — meaning in context | She declined a second helping of soup. — meaning in context |
| Reserve 2 | As the temperature declined, the lake began to freeze. — What happened to the temperature? | The guest declined to join the tour. — What did the guest choose to do? |

Key check: decrease in sense A is not necessarily stopping or a fall in population — in
the growth example it is the growth rate. Sense B is not a decrease or acceptance; a
valid rephrase could be "The manager refused to let the guest check out later" if
context is kept. A choice item needs parallel options and one correct answer. These are
QA-planning material, not six approved independent families: some need checking
whether structural similarity reveals the solution, what evidence type it is, and the
difficulty. Not checked by a rater, not recorded, no full rubric. **Never count these in
released inventory.**
