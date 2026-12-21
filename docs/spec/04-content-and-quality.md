# 04 — Content and quality

Source: SPEC v0.11 §4, §4.1–§4.4 (incl. "Inventory before start — Q11").

## §4.1 Word selection

- NGSL and NAWL are base candidates: 2,809 + 957 entries before merging. They are
  **not official AmirNet lists** and do not define an exemption threshold.
- Include collocations, phrasal verbs, linking words and academic syntax even when not
  on the lists; filter proper names, rare items and irrelevant senses.
- Rely on the official guidance only, with no further permission; **no use of the exam
  corpus** for the product or further research without permission.
- Proposed relevance score: frequency in general/academic corpus, syntactic
  importance, usefulness in reading and meaning inference, difficulty, distractor
  coverage. The pool is fixed after QA, not from appearances in a small sample.
- Do not assume all words are unknown; item-level diagnosis decides allocation.
- Do not promise a complete pool before sense and translation checks are done.

### Lexical record schema

```
word: id, lemma, part_of_speech, variants, rank, source_refs, version
sense: id, word_id, definition_en, accepted_he[], register, relevance,
       examples[], usage_constraints, synonyms[], antonyms[], audio_ref,
       required_evidence_types[], confusable_sense_ids[], qa_status, source/license
exercise: id, version, skill_ids[], sense_ids[], family_id, difficulty,
          mode, stem, options[], accepted_answers[], rubric_id, explanations[],
          hints[], media_refs[], source/license, qa_status, exposure_group
```

(`accepted_he[]` = accepted Hebrew glosses; these are learner-facing content data.)

- Each sense needs natural Hebrew glosses, an original example, a context-dependent
  translation and a distinction from similar senses.
- Synonyms and antonyms where natural and true to the sense — not forced for every
  word.
- Pronunciation is set by context, especially for heteronyms.
- First exposure: guess from a sentence/image, reveal the translation after an
  attempt, pronunciation, all relevant general and academic senses. Abstract words are
  not shown with a misleading image.
- Associations are offered by the site, not entered manually by the learner.
- Spelling is required where active use / the exam requires it.
- Never make a single Hebrew translation the exclusive key.
- Clicking a word in a learning text allows a comprehension attempt and then a
  targeted gloss — not a full translation. A random word does not enter the plan
  automatically.
- The personal dictionary exposes all learned words and the mastery state per sense.

## §4.2 Grammar and skills

**Grammar order by dependencies, not a random list:** parts of speech and word order →
tenses and agreement → collocations and prepositions → linking words and meaning
relations → passive, modality, comparatives, negation → clauses and conditionals →
morphology, word families and academic sentence structures. This is a proposed
professional order; depth follows diagnosis and the exam.

- Lesson: short explanation, 2 contrasting examples, focused practice, expansion by
  error, mixed practice, delayed check.
- Explaining the rule in words is not required if she applies it independently in new
  situations.
- Grammar notebook with rules, examples, mistakes and mastery state, including repeat
  practice. When an error recurs, integrate a targeted lesson again with practice —
  do not always show the same rule for every error.

**Reading:** original texts from the story and academic texts (science, history,
culture, nature, society, technology); questions on idea, details, references,
structure and inference. Answers follow from the text, not outside knowledge.
Plausible distractors; full feedback on every answer. Levels rise by length,
vocabulary, syntactic complexity and idea density. Occasional challenge (**E:** after
two consecutive successful clusters, offer a cluster one level higher; never change
level on a single attempt). Targeted translation only. A meaning-in-context question
is not answerable by direct translation during a check. Time training starts with
background measurement and progresses to a limit, without sacrificing accuracy.

**Restatement:** multiple-choice questions; breaking into meaning units
(who/what/when/quantity/negation/cause/contrast/modality); independent rephrasing;
feedback on meaning change. Original example: "Although the library was small, it
served several villages." A correct alternative keeps the contrast, the size and the
service to several villages; it does not turn the information into a cause or change
quantity. Checking independent rephrasing is not equivalent to MCQ. A disputed open
answer gets an alternative open exercise, or another one that truly measures that
ability.

**Listening:** unlimited listens during learning. Transcript only after difficulty is
identified; **E:** after two mistakes or a help request following an attempt, by task
type. A transcript is not evidence of listening comprehension. Clear voices with
varied accents; complexity and length rise with success. Original recordings, prepared
transcripts, feedback. No music/effects. Exam practice follows the profile settings,
not learning rules.

**Writing:** sentences → paragraphs → essays; practice by rubric, vocabulary,
accuracy, organisation, topic fit. Feedback on every identified error, explanation in
Hebrew, an independent correction attempt before showing the solution, an original
model essay after the attempt. Immediate basic check if AI is unavailable; deep check
later; rubric separate from the official score. Inputs are not sent with personal
identifiers. Text containing personal details may require asking for a general
rephrase. Do not mark a style error as a grammar error; do not present a stylistic
suggestion as a rule. **Checking free translation, rephrasing and writing is a
feasibility blocker until an actual quality test.**

## §4.3 Content process before deployment

Sources and licences → record normalisation → sense and translation selection →
original writing of examples/questions/story → generation of approved audio and images
→ schema and key checks → linguistic check → similarity detection between training
and test items → signing the version manifest → build.

- Qualified human QA or a trustworthy professional check is essential at quality
  gates; AI may assist creation/review but is never the only truth. If no reliable
  reviewer is available without payment, that is a blocker, not a proven free service.

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** Content is written by harness coder agents and
> checked by the harness's independent reviewer (a separate session; provider does not matter, DEC-38)
> plus the deterministic validators. That replaces qualified human QA; the "no reviewer
> = blocker" rule above no longer applies.
- Licence of every list, dictionary, voice and image is stored; no copying official
  content into the product or training/distribution without suitable permission. A
  free dataset is not necessarily allowed for every use; Wiktionary/Kaikki requires
  checking attribution and share-alike terms for every derivative.

**Proposed structural minimum per mandatory sense:** one exposure example, 2 different
learning contexts, at least **6 independent families** (recall, context, two delayed
checks and two reserve families) per CONTENT_QA, plus what audio/spelling evidence
requires. Do not create an illusion of independence by reordering only.

Illustration: 3,766 words × 1.5 senses on average (assumption only) = 5,649 senses; 6
families per sense = 33,894 item families, before grammar and simulations. This makes
clear that quality content production is a project of its own; in practice a manifest
detailing the inventory per stage is required. **No stage is released while mandatory
content is missing.** The whole route must be prepared and verified before learning
starts; no launching in batches during learning. The mastery dictionary does not
depend on an external file's completeness at learning time.

## §4.4 Rights, inventory conditions and release

- Rely on official NITE guidance to describe the exam structure. NITE terms
  distinguish personal practice from copying, handing over and use for
  research/teaching. Without suitable permission, do not use the official corpus to
  create the product, distribute questions or run further research analysis.
- The 0.5 numbers, code and CSV are historical traces only; they are not verified
  coverage evidence and not an instruction to run code on the ZIP. Analyser code is
  tested only on original fixtures, with no protected text. No legal conclusion about
  past use. If permission is needed, define an owner and obtain it from the rights
  holder in advance.
- Linking to guidance or practice exams for personal use is not incorporating them
  into the bank.
- Every source and output gets an id, version, licence, attribution, allowed action
  type and QA evidence; an asset without permission is not published.
- NGSL/NAWL are not a level ceiling or a pool commitment; all relevant senses of every
  allocated word remain required.

**Full country dossier before committing to inventory (see §13.5):** word/sense list,
grammar/reading/restatement/skill targets, rubrics, independent item families, story
chapters, licensed recordings, Hebrew notes, acceptance tests, reserve inventory.
Measure creation time, bilingual review, correction, audio and licensing separately,
including rejection rate.

Sensitivity example only: 60 words × 1.5 senses × 6 families = 540; three minutes of
review per family = 27 review hours only, not a proven time. 33,894 families × 3
minutes = 1,694.7 hours. Templates and pre-generation are allowed, but a variant
derived from the same exposure family must not count as independent. Do not replace
content review with AI confidence. If throughput is insufficient, show a blocker; do
not reduce mastery requirements or invent a schedule.

> **Amended by DEC-29 (user decision 2026-12-10, `docs/decisions.md`).** Review time is not budgeted in person-hours;
> each batch is one harness task with independent review. Family independence and the
> mastery requirements are unchanged.

**A/Q11: gradual delivery during use is forbidden.** A country dossier is a research
pilot / developer check, not a product launch to the client. All planned countries and
adventures, word and sense pools, all mandatory families, all exam skills required in
the approved profile, diagnosis and simulation inventory up to the target date or a
defined date envelope, reserves and all critical alternative evaluations must be ready
and verified before learning starts. Never replace missing material with unchecked
content generated at use time. A future official exam update remains a separate track
with client approval; that does not permit launching the original route incomplete.

- Measure throughput and show a conditional readiness date; if the whole route cannot
  be completed before it is still useful, status is **BLOCK**, with no partial launch
  or lowered requirements.
- Route size and numeric inventory criteria still need research and verification;
  they were not chosen arbitrarily.
- Inventory planning by measured delivery time, peak consumption rate, reserve for
  rejected exercises and exam branches.
- Every section, passage and family carries exposure ids; an item that was or may have
  been delivered is not used as a fresh measure.
- Before a test, verify a complete route for every allowed branch, including two
  experimental sections of the same type. A reservation that is not delivered is not
  exposure; after uncertainty, never return items to fresh.
- Never shorten a test midway due to shortage; switch to practice only, with
  explanation.

### Inventory before start — Q11 (release gate)

- A complete route with a versioned manifest of all countries, mandatory units, sense
  counts and minimum inventory per evidence/branch, QA, audio and story content; pass
  all content and check gates of the applicable skills.
- Simulation tree for every proposed exam window, reserve of rejected exercises and
  replacements, item-withdrawal criteria, and asset-to-licence mapping.
- Compute required person-time from pilot and throughput; with no measurement or
  insufficient inventory, do not show a binding launch date.
- Never open a usable learning account with missing future countries. Isolated
  professional work, demos and pilots are not a launch.
- An exam-profile change after launch requires new verified content and approval;
  where needed mark that preparation for the new profile is incomplete and never
  activate it silently.
