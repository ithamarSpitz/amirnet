# Background parts 03–04 — Learning protocol and content QA (v0.5)

Source: SPEC v0.11 Appendix B, Part 03 (`LEARNING_PROTOCOL.md`) and Part 04
(`CONTENT_QA.md`). **Background only — planning candidates, not binding** where the
active parts differ. Translated closely; minor wording condensed.

## Part 03 — Evidence, planning and forecast protocol

Extends active §3, §5, §8. Q03 unchanged: valid historical verification of all senses
opens the gate even if a word was forgotten meanwhile; mandatory correction remains.

### 3.1 Research principles and parameters

- R4 (spacing meta-analysis) supports spaced reviews, with a possible advantage of
  longer gaps at a delayed test; it does not fix 24/72h for every learner. R7: measure
  meaning recall and word-form recall separately. R6: retrieval practice plus feedback
  help but do not give an AmirNet threshold. R9: FSRS sets probability and review time;
  raising desired retention raises load. Three things are separate: observed result,
  mastery evidence, probabilistic scheduling. 0.9 is never knowledge approval or a
  score.
- Base candidate v1: independent recall evidence, comprehension evidence in a new
  context (two families), first delayed verification ≥24h after the later of the two
  initial evidences, second ≥72h after the first (a valid verification attempt, not a
  failed one), audio/spelling/production evidence where mandatory. Checks on different
  logical days and server time. Never run a check early and store it as delayed.
- FSRS retention 0.90 candidate; library version and rating mapping fixed; do not
  calibrate personal weights from little data. If FSRS due precedes the verification
  window, the review is allowed but does not fill delayed evidence; if it exposes the
  answer it is not a mastery check. **E:** the delayed verification runs before answer
  exposure in the same day unit; a revealing review in the last 12 hours pushes
  verification later (a caution rule, not a research finding; check for starvation).

### 3.2 Decision contract

| Attempt result | Mastery update | FSRS | Handling |
|---|---|---|---|
| correct_independent, confidence=known when required | evidence by type, time and family only | Good candidate if real recall | continue / schedule |
| correct_independent but confidence=hesitated/guessed in a mastery check | no verifying evidence | never report Good/Easy when recall not proven | independent alternative exercise |
| correct_assisted | not verifying | no positive review | feedback and practice |
| wrong_confirmed in a valid recall question | back to correction for the checked sense | Again | focused explanation; historical evidence kept |
| wrong_confirmed in a multi-target context question | do not auto-fail every word in the text | only if clearly a recall failure of the sense | focused diagnosis |
| uncertain / technical_error / pending | no change | no update | equivalent alternative, or check queue |
| duplicate / stale / withdrawn | no change | no update | existing receipt / replacement |

- **E FSRS mapping:** Again = valid recall failure; Good = valid independent recall;
  Hard only for a correct but hard recall with clear evidence, never for a wrong one;
  avoid Easy initially (not derived from speed alone). Exposure and recognition
  activities create no fake reviews.
- Every decision links rubric, item version, time, aid type, decision source and
  confidence (diagnosis/mastery only). `ever_verified_valid` computed from the valid
  evidence chain; `current_mastery` drops on a verified failure. No self-assessment
  alone. Test dedup and out-of-order events; FSRS history reproducible from the same
  events; invalidation requires a card-state rebuild or documented correction.

### 3.3 Gate scenario table (controlled example, not product code)

| State | Pass eligibility | Result |
|---|---|---|
| 59/60 words verified, the last succeeded only today | No | delayed check missing |
| 60/60 verified, 5 forgotten before the gate | Yes if other conditions met | 5 to correction queue, no new words before mandatory |
| 60/60 in the past, defective evidence withdrawn for a sense not otherwise checked | No if the gate is not yet open | needs alternative valid evidence |
| Gate already open, then evidence withdrawn | achievement kept | mandatory correction, report update |
| All words passed, mandatory grammar failed | No | update grammar planning, not endless more words |
| Word with 3 senses, 2 verified | No | third sense is checked |
| Delayed diagnosis not yet due | No | practise and learn other tasks in the same country per plan |
| AI unavailable and an essential writing check pending | No | basic feedback, verified equivalent alternative or queue; never MCQ instead of an essay |

### 3.4 Deterministic work schedule

- A priorities: previous plan in full (incl. words already allocated) before
  simulation/new reviews; then the simulation obligation decision; mandatory reviews
  before new-word allocation. The special simulation plan includes error analysis and
  may exceed 60 minutes only in the service period on the day it happens; never defer
  a previous mandatory task to fit a test. Respect the 6-hour limit after the service
  period. No allocation beyond budget for a new day because a day was missed.
- A previous task remaining? The day starts with it, keeps the revision and advances
  only after server confirmation. Time already used today counts; it is not reset after
  finishing yesterday's plan. At local midnight a task does not vanish; simulation
  times and timers in UTC.
- **E:** a mandatory review not possible due to its time window is `scheduled`, not
  `overdue`; do not block local material only because a future check exists, but do not
  unlock a country. Technical `pending` is not completed; a check pending is not a debt
  to redo repeatedly, and waiting does not freeze the rest of the plan. Never skip a
  mandatory task due to unavailability; verified alternative or declared waiting.
  Blocked prior due to server/AI: show reason, no new plan of mandatory material;
  existing material that does not change eligibility is allowed.
- **New-word allocation (E):** minutes per sense unit from the median and P75 of recent
  valid events; exclude network/pause/service-error time. Until 20 attempts per family,
  use a conservative trial default marked uncalibrated. Keep a ≥7-day forecast: reviews
  already required, verification checks, grammar/reading/listening/writing time,
  simulation and analysis. Add one unit only if there is reserve across the whole 7-day
  window, no overdue, an open mandatory unit, and independent inventory.
- Fatigue reduces load via shorter units, breaks and splitting the day — never cancels
  proof of knowledge. After two similar errors switch practice type; after three failed
  recalls in different contexts add a focused lesson; never fail a word due to a
  content error. After different methods still fail, report a bottleneck and continue
  other tasks in the same country. Method-efficiency measures use delayed checks with a
  denominator and sample, not immediate success only; no causality claims from one
  person.

### 3.5 Simulation debts and forecast

- **E:** after the prior plan, at most one full test per day; if debts accumulate,
  first a valid simulation if there is no valid measure in the last week and time
  remains for test + analysis + critical debts. After analysis, another on a different
  day only with evidence of a problem needing re-measurement, fresh inventory and time
  to exam; otherwise the old debt is `skipped` with reason. Last week before the exam:
  do not cram old debts for statistics. No invented pressure without a date. The weekly
  threshold is a planning proposal from the approved frequency.
- Test cases: fixed day with prior plan; postponement crossing a week; three debts; no
  fresh bank; changing date; interrupted simulation; a day with 50 minutes already
  studied; last week. The obligation record is kept even when not performed.
- Report fields: `ever_valid / total_required`, `current_verified / total_required`,
  `due_review_count`, `late_accuracy = correct_independent_delayed /
  valid_decided_delayed`, separate denominators for uncertain, guessed, assisted; never
  show 100% with no denominator. Simulation results by profile, section position and
  internal level, not averaged over tests of different levels. Phone exposure and
  practice are not readiness. Pace forecast: conservative/middle/optimistic scenarios
  from real times and blocked days, not an exemption probability.

### 3.6 Reproducible quantitative results

`capacity_envelope.csv` is an optimistic arithmetic time-bound model only, not memory
prediction: total time per sense of 4/8/12 minutes (assumptions), 1.2/1.5/2.0 senses per
word, 60 minutes/week deducted for a minimal simulation scenario. Excludes gate blocks,
recall failures, excess review load and AI availability, so it is neither a forecast
nor an absolute bound. The earlier model (480 + 720 runs) is an archive of gate
comparisons and does not implement v0.5 rules. Diagnosis data and an empirical
time-per-sense model are needed before committing to country/word counts.

## Part 04 — Content, inventory and quality control

Status: E — professional design to complete active §4; QA thresholds are proposed
criteria. B — no ready pool, senses/translations not all checked, no human expert
evaluation. The product must cover every skill required in the approved profile.

### 4.1 Source and version chain

- NGSL 1.2 (2,809 units) and NAWL 1.2 (957) are starting points only, both **CC BY-SA
  4.0** per the authors' pages [R18, R19]. Their unit is a modified lexeme set, not a
  dictionary sense; do not add the numbers and declare 3,766 unique words or an
  exemption requirement. Download the official source when preparing content, pin
  version/hash, record rights and attribution.
- Wiktionary/Kaikki: record source and derivative terms, separate derived data from
  original content, check share-alike obligations.
- **Local dictionary only at use time:** no network request to a dictionary per
  exercise. Never copy translations from a commercial dictionary or NITE questions. A
  word-list licence does not cover sentences, images or voices.
- Every asset carries `source_url, source_version, retrieved_at, sha256, license_id,
  author, attribution, transformation, reviewer, approval_status`. Credits accessible
  on the site.

Content preparation process:

1. Import lists and a licensed corpus; dedup by lemma, POS and inflection group without
   wrongly merging senses.
2. Select useful general/academic senses; a rare technical sense is marked `excluded`
   with reason, not hidden. Every source row needs a documented mapping or exclusion.
3. Coverage report on original/licensed reading passages: covered tokens, lemma types,
   POS, multi-word expressions, off-list words and their role. Separate report on keys
   vs distractors. The exam file in the original project was for local structure
   analysis only; never put its text in the product or copy questions. No real full
   import or numeric coverage computed in that round.
4. Define mandatory areas per stage by difficulty, dependency, frequency and
   usefulness; never set the country count from an arbitrary list size. Words known per
   diagnosis are not exempted from delayed recall checks.
5. Original writing and expert review. Definitions, examples, distractors,
   translations and recordings approved per item. **An AI generator is never the source
   of truth for a key.**
6. Build an immutable version; automated checks, content review and manifest. An item
   that passed automation but not language QA = `draft`. Changing a key/sense/question =
   a new version, never a silent fix.

### 4.2 Detailed content contract

| Entity | Required fields | Check |
|---|---|---|
| lexical_entry | lemma, POS, inflected_forms, homograph_group, multiword, sources | no duplicate ids; distinguish verb/noun |
| sense | id, entry_id, definition_en, he_equivalents, accepted_variants, common_misconceptions, excluded_variants, register, relevance_reason, evidence_profile, version | at least one correct translation per sense; distinction from a competing common sense |
| relation | sense_id, target_sense_id, relation_type, usage_note | a synonym does not replace the word in every context; antonyms only if they exist |
| exposure | sense_id, context, translation, visual_ref_optional, audio_ref, guide_explanation | guess before translation; context clarifies the sense; image does not hint a wrong sense |
| item | skill, sense_targets, family_id, exposure_group, difficulty, response_type, support_policy, stem, solution, distractor_reason, rubric, estimated_seconds | solvable without outside knowledge; one unambiguous key or a multi-answer key |
| passage/audio | passage_id, version, length, topic, transcript, voice_license, audio_timing, linked_items, external_knowledge_required=false | passage, questions, transcript and audio match; no repeats in tests |
| chapter | prerequisite_ids, required_evidence, mission_ids, optional_pool, locale/theme, version | no dependency cycle, stage closed until all mandatory conditions, enough inventory for an alternative |
| simulation_section | profile_version, slot, internal_level, item_ids, exposure_groups, time_seconds, reserve_group | time profile, independence, inventory, key secret until the end |

Original example: `record` (noun: record/registration; verb: to document/to record
audio), with different pronunciation and separate context. An exercise identifying a
medical record does not verify the verb. Knowing a lemma does not imply all senses. For
words like `bank` not every synonym/antonym fits both senses. Check natural Hebrew and
accepted variants (gender, number, prepositions, inflections) per what the item
measures; never accept answers by substring or text similarity alone.

### 4.3 Minimum inventory and bank separation

- Per mandatory sense: original exposure, two different contexts, a direct recall item,
  a context item, two delayed-verification items in separate families, and at least two
  reserve items for correction/uncertainty. Extra independent items when spelling,
  audio or active use is mandatory.
- Practice items may repeat after a gap, but an item whose solution was exposed is not
  new evidence in that family. Reordering options, renaming, or translating the same
  sentence is not a new family. A reading passage and all its questions are one family
  for independence.
- Every sense must meet inventory before the country is released. When inventory falls
  below threshold: re-plan and fill with verified content — **never real-time AI
  generation of an unchecked item.**
- Three logical pools separated by `exposure_group`: practice (incl. diagnosis if
  separated from verification families), mastery/reserve, simulation. The AI evaluation
  (gold) set is also separate. Usage on any device records exposure before returning an
  item, even if abandoned. Text-match checks detect identical and similar versions
  (normalisation, n-gram, similarity; human pass for near cases); low similarity is not
  proof of semantic independence.
- Arithmetic estimate (not existing content): 3,766 × 1.5 × 6 = 33,894 families; two
  context examples per sense add 11,298 contexts; with 2.5 senses average, 56,490
  families. Each country package needs a manifest of units, senses, items per type,
  unexposed evidence families, media, licences, expected QA time. Items may be packaged
  as JSON per country/module within Pages limits, keys stored separately, lazy load.

### 4.4 Content rubric per exercise type

| Type | Validity conditions | Distractor / failure types | Mandatory feedback |
|---|---|---|---|
| Sentence completion | four options, one correct in meaning and syntax; natural context cue | same-POS word not fitting meaning, collocation, linking words | explain the link in the sentence and each distractor |
| Translation recall | acceptable open answer; context narrows sense if ambiguous | translation of another sense, negation/inversion, partial answer | show the required sense and a correct alternative translation; never reject a valid synonym |
| Grammar | tested rule tagged; valid alternative answers recognised | tense, agreement, position, word form, prepositions | short explanation and option to expand; application in a new context |
| Reading | every answer provable from the text; no country knowledge needed | true detail that doesn't answer, causality change, wrong reference, over-generalisation | quote/mark the relevant part of our original text; explain each option |
| Restatement | keep actors, quantity, negation, time, causality and modality | change of one semantic component, vague wording | unit breakdown and meaning-change explanation; independent rephrase ≠ choice |
| Listening | clear audio, matching transcript, no visual hint to the answer | similar keywords, detail from another dialogue, quantity | targeted explanation; transcript only on difficulty in learning |
| Writing | understandable prompt, rubric, original model that is not a mandatory template | off-topic, structure, accuracy, error vs style | explanation, self-correction, then model; accept varied wording |

Original QA examples (not official, not released): "Although the road was narrow,
buses used it regularly." → "Buses used the road regularly despite its limited width"
is correct; "Because it was narrow..." is wrong (contrast turned into cause).
Completion: "The researchers decided to ___ the experiment after the equipment failed."
— check that a distractor like `postpone` is not also valid next to `suspend`; if both
are plausible, narrow the context or replace the distractor. Pronunciation example
`lead` (metal vs to guide) requires audio QA.

### 4.5 Content check and distribution

- Automation: 100% of items pass schema, references, answer-id matching, missing
  explanations, version traceability, media file, hash, licence, no PII, no duplicate
  family, no orphan required unit; graph reachability and gates.
- Meaning/translation/fairness: reliable review of every mandatory item, plus an extra
  independent review for disputed/simulation/rubric items. If the only reviewer is the
  AI that created the content, it cannot be marked `reviewed`. No requirement to hire a
  paid reviewer, but availability of a skilled person or another proven free way is an
  open blocker. QA time sensitivity: 33,894 families × 1/3/5 minutes = 565/1,695/2,825
  hours, before contexts and fixes.
- Item withdrawal: `withdrawn` with reason and time; never reallocated; an active
  attempt on a disqualified version is paused with no learning failure; invalidation
  only of evidence depending on the item; past eligibility cancelled for a gate not yet
  opened if valid evidence disappears; opened achievements are not re-locked; the
  learner gets a correction/alternative check. A rubric change requires a new benchmark.
  Content found to be protected is removed from distribution including previews where
  possible; no personal content in the build.
- Per version a release record: source, counts, licence manifest, reviewer, QA date,
  known defects, approved skills, reserve inventory, rollback plan.
