# Background parts 07–08 — Validation protocol and research (v0.5)

Source: SPEC v0.11 Appendix B, Part 07 (`VALIDATION_PROTOCOL.md`) and Part 08
(`RESEARCH.md`, incl. 0.4/0.5 updates). **Background only.** Active equivalents: part 12
(evaluation), part 10 (drafts — note the active B01 finding that KV cannot express the
expiry contract as originally written), part 13 (feasibility).

## Part 07 — Quality, quota and privacy validation protocol

All gates are T/B until actual evidence. Do not start building a component that depends
on a failed gate. Do not ask the client to pick a model or provider to solve a
professional failure.

### 7.1 Open-answer benchmark

Three independent tracks: **(V)** translation/meaning recall, **(R)** restatement,
**(W)** independent writing. A model good at general English is not necessarily good at
judging Hebrew, restatement or explaining mistakes; never certify a checker by model
name, a code benchmark or a few good free answers.

Gold design: originality and a rubric per item; separate family groups for development
and holdout; alternative correct answers and edge cases. Independent judging without
seeing model output. Writing: preferably two raters skilled in English agreeing on the
rubric before deciding; an unresolved dispute gets `gold_uncertain`, which is not used in
correctness denominators. Never drop edge cases because the model fails them; report the
dispute rate. Gold items are never shown to the learner. No free reliable checker → B.
Never present synthetic test data as expert data.

| Track | Required truth cases | Hard error cases |
|---|---|---|
| V | different accepted translations, inflections, correct Hebrew spelling, sense in context | other sense of the same word, partial translation, negation, similar word, gender where meaningful |
| R | active/passive, different order, synonyms, punctuation | change of who/what, causality vs contrast, quantity, time, modality, addition/omission |
| W | sentences/paragraphs/essays at various levels, valid styles, on-topic answer | correct language but off-topic, missing reasoning, syntax errors, spelling, organisation, repeated errors, length bias |
| General | short/long input, Unicode, RTL/LTR, punctuation | prompt injection, PII, empty string, malformed model output, wrong language |

**Proposed writing rubric (not NITE's):** four dimensions scored 0–3 with anchor
examples — topic fit and argument development; organisation and cohesion; linguistic
accuracy; appropriate vocabulary. 0 = no evidence / irrelevant; 1 = partial ability with
significant damage; 2 = sufficient for the stage level with errors not harming the core;
3 = consistent and accurate for the stage level. Candidate decision rule: **at least 2 in
every dimension on two fresh tasks**, not an average hiding a failure. Anchor each stage
with gold samples and check inter-rater agreement; not used until professionally
approved. CEFR [R25] is a conceptual anchor only.

### 7.2 Sample size and acceptance measures

- **E:** false accept ≤2%, false reject ≤5% at coverage ≥90% **per check family**, not on
  a combined average. FA = incorrectly_accepted / gold_wrong_decided; FR =
  incorrectly_rejected / gold_correct_decided. Also report relative to all
  gold_wrong/gold_correct, abstain per group and the gold_uncertain rate. Coverage per
  correctness subgroup.
- Exact one-sided binomial (Clopper–Pearson) 95% CI per rate. With 0 errors the upper
  bound = 1 − 0.05^(1/n): ≥149 gold-wrong decisions with no false accept for ≤2%; ≥59
  gold-correct with no false reject for ≤5%. One error or item dependence needs more.
- Proposed initial holdout ≥200 gold_wrong + 100 gold_correct per V/R/W, plus development
  and edge cases; 900 answers total is a proposed minimum, not proof per stratum. Related
  families are clusters; report per family; correct for multiple testing if a joint claim
  is needed.
- Writing also: per-dimension inter-rater agreement (weighted kappa or a suitable ordinal
  measure), gate-decision agreement, missed significant errors, flagged non-existent
  errors, correction quality and Hebrew explanation. **E:** ≥90% agreement on the gate
  decision and no critical wrong feedback. Re-run the same answer ≥3 times on a varied
  sample to detect instability (not independent observations).
- No decision → `uncertain`, never a fake partial score. Benchmark record: provider,
  plan, exact model id, prompt/rubric version/hash, gold version, response/usage, error
  labels, latency, dates, assessor. Schema-valid JSON is not correctness [R22]. After a
  model/prompt/rubric/settings change, re-run on a new/protected holdout before the gate.
- Research examples: "She has lived here since 2020" vs "She moved here in 2020 and still
  lives here" — equivalent; "She lived here until 2020" changes meaning. "I prefer
  travelling with friends because I enjoy shared experiences" is not an error because of
  British spelling; a fluent off-topic essay fails relevance.

### 7.3 Trial and learning-day cost

R12 rates: GPT-OSS 120B 31,818 / 68,182 neurons per million input/output; 20B 18,182 /
27,273. Verify Free permission per model on the account, not only price. 2k in / 2k out
(incl. billed reasoning) is a stress assumption: 120B ≈ 200 neurons/call, 20B ≈ 90.91. At
8k/day planning budget ≈ 40 / 87 calls. 900 evaluations × 200 = 180k neurons ≥ 23 quota
days, excluding development, retries, a second model or re-runs; 900 × 90.91 ≈ 81,819 ≥ 11
days. Apply local rules first (e.g. translation identical to a verified key, closed
typing) and send to AI only when needed. Do not assume 20B is as reliable as 120B.

Quota tests: local quota exactly at reservation, two competing jobs, long output, timeout
after the provider consumed, reset at 00:00 UTC, a request spanning reset, 429, provider
unavailable, non-Free account, price changed, model retired. In all: no charge, no
duplicate evidence, unknown usage does not auto-release a reservation, capped retry,
durable job until TTL. Prove via account docs + dashboard + measurements, never by adding
a payment card. Cloudflare standard inference documents no content retention beyond
execution, with exceptions; stateful features/logging/batch are not covered [R21]. No AI
Gateway logging, prompt caching of personal content, tools, batch or PII. No sending if
identifying info cannot be removed without changing the answer.

### 7.4 Candidate solution for 30-day expiry during suspension

Risk: Supabase Free may pause after low activity; a paused DB and cron cannot guarantee
deletion on day 30, and a provider backup may persist. Blocking reads only at restore is
not deletion on time.

Candidate E/T (superseded in part by active B01): Supabase stays the source of truth for
results, validity, metadata and progress; **Cloudflare Workers KV Free** used only as a
temporary vault for answer text and drafts with absolute `expiration` = created_at + 30
days. No raw text in Postgres, backups, logs, service-worker cache, URL, analytics or
long-term feedback. Metadata: opaque_id, created_at, expires_at, revision, state. Vault
reachable only by a Worker authenticating the user against Supabase; server-side expiry
check on every read. Write to the vault first, then a transactional DB reference; orphan
keys expire automatically; retries never change expiry; debounced draft updates keep the
original expiry; two-device sync test needed (eventual consistency, per-key write limit).
Long-term feedback uses categories and paraphrase, not span/correction fields that
reconstruct the answer.

KV Free per docs: 100k reads/day, 1k writes/day, 1k deletes/day, 1 GB stored. A 6-hour
scenario with autosave every 30 s of continuous editing = 720 writes; plus 60
submissions/versions = 780 (<1,000 before retries/devices). Per-keystroke saving would
exceed it; debounce, hard cap, queue and server confirmation required. If no solution
achieves the deletion meaning the client requires → privacy blocker B; never shorten
retention or keep text beyond it covertly.

### 7.5 Evidence per gate

Per-test manifest record: test_id, requirement_ids, environment, version, exact
inputs/hash (no personal info), expected, observed, status, evidence, date, reviewer,
defect_id. Distinguish `NOT_RUN`, `BLOCKED`, `FAIL`, `PASS`; documentation checks
separate. Live tests needed for: password (incl. expired/used), push on Android with the
site closed, restore/suspension, RLS, CPU and neurons, 6h load, duplicate attempt,
content update, device comparison, expiration.

## Part 08 — Research appendix and feasibility (v0.5)

### 8.1 Evidence level

Public-source research, document review and local calculation only. No live cloud test,
no human expert evaluation, no client learning result, no content-quality approval.

### 8.2 Re-analysis of the supplied file (historical; corpus not used further)

`amirnet_practice(1).zip` was opened: three Markdown transcripts, answer keys, an
extraction report and a structure description; no recordings or source screenshots.
Counts: test 1 — 8 sections, 32 MCQ, 50 min; test 2 — 8 sections, 27 MCQ + 4 typed, 46
min; test 3 — 7 sections, 23 MCQ + 1 writing, 51 min. After dedup: 6 exact duplicate
sections; 17 unique sections; 63 unique keyed items (59 MCQ, 4 typed) plus one writing
task; 46 unique core items (24 completion, 10 reading, 12 restatement); 9 of 63 need
unavailable audio. Two unique reading passages of 254 and 298 tokens. 2,481 token
instances and 1,009 distinct written forms in questions/options — **not** the number of
words the client must know. Per active §4.4 this corpus must not be used for the product
or further research without permission.

Content implications (for original item writing):

| Item family | Observed patterns | Original-creation guideline |
|---|---|---|
| Completion | collocations, phrasal verbs, syntactically similar distractors, connectors | at least one unique answer after checking all options; not translation recognition alone |
| Reading | details, paragraph role, references, understanding alternative wording | independent source text, 5 questions with textual evidence, graded difficulty |
| Restatement | quantity, time, logical relations, structural and lexical change | distractors change one or more essential properties; the correct answer keeps full meaning |
| Grammar | passive, word form, adjective/adverb, structure agreement | mixed check in different sentences, no hint naming the rule |
| Word formation | irregular plural, noun, prefix and inflection, more than one correct form | multi-valued key, spelling and syntax in context; never reject a valid alternative |
| Listening | two question types from passage descriptions and options | never reconstruct missing passages from imagination; create new material and check against the official spec |
| Writing | stating an opinion/explanation at a set length, organisation and language | gradual practice; independent rubric, not NITE score calibration |

### 8.3 Pedagogical principles and status

| Principle | Source | Implication | Not proven |
|---|---|---|---|
| Spaced learning | Kim & Webb meta-analysis [R4] | reviews on different days and delayed retention check | one optimal gap per word |
| Retrieval with feedback | [R5, R6] | questions without options alongside context comprehension | every correct answer is mastery |
| Varied deliberate activities | Webb et al. [R7] | matching, writing, completion by knowledge type | one method always best |
| Learning from context | [R8] | texts complement explicit practice | reading alone teaches all words |
| FSRS parameter | [R9] | start at 0.90, adapt from history | guaranteed retention or official threshold |

The 24/72h proposal, two occasions, 4/5 skill items, the three-level model and other
values are candidates for validation. Proposed 1–2 week calibration (not run): actual
time per sense, unaided failure rate, share of known words, review load, item families
needed, waiting before a gate. Never shorten checks the client required.

### 8.4 Capacity simulation (research code only; historical)

7 Dec 2026 → 28 Feb / 31 Mar 2027; raw ceilings 224/410 hours. 24 combinations × 20 seeds
= 480 runs; scenarios optimistic/middle/stress (2/4/6 minutes initial per word, 0.5/1/1.5
per review, 95/80/65% success, 65/50/40% time on words, 0/8/16 missing days). Median
verified words at period end with 60-word groups vs no-gate control: optimistic 357/2,004
(28 Feb), 593/3,491 (31 Mar); middle 108/561, 114/971; stress 51/199, 52/343. **Planning
finding:** "all words verified simultaneously" can cause starvation → led to the Q03
decision (`ever` rule).

**4.1 Comparison after Q03 (6 Dec 2026):** 720 runs, simultaneous `verified` gate vs
`ever` rule, to 31 Mar with 60-word groups: optimistic 593 → 651.5; middle 113.5 → 323.5;
stress 51.5 → 151.5; median blocked days 92→86, 84→62, 51→43.5. The approved rule reduces
the bottleneck in this model; it does not prove a learning pace. Never lower the
verification threshold to meet a time target without a client decision.

**0.5 capacity envelope by senses:** 162 arithmetic scenarios (`capacity_envelope.csv`),
50% of remaining time on words, 1.5 senses average; equivalent extra words (not
verification): 28 Feb — 820 / 410 / 273 at 4 / 8 / 12 min per sense; 31 Mar — 1,724 / 862 /
574. Conclusion: measure minutes per sense, do not force a country size.

### 8.5 Sources (6 Dec 2026)

- R1 NITE, guidance for examinees — https://www.nite.org.il/other-tests/amirnet/tips/
- R2 NITE, FAQ — https://www.nite.org.il/other-tests/amirnet/faq/ — gradual change from 2027, score 50–150. R2a https://www.nite.org.il/news/notice-260326/ — read-aloud and experimental writing from April 2026.
- R3 NITE, terms of use — https://www.nite.org.il/using-practice-tests/
- R4 Kim & Webb, spaced practice meta-analysis — https://doi.org/10.1111/lang.12479
- R5 Nakata, repeated retrieval — https://doi.org/10.1017/s0272263116000280
- R6 Memory enhancement techniques for L2 vocabulary — https://doi.org/10.1177/13621688211053525
- R7 How Effective Are Intentional Vocabulary-Learning Activities? — https://doi.org/10.1111/modl.12671
- R8 Incidental vocabulary learning meta-analysis — https://www.cambridge.org/core/journals/language-teaching/article/how-effective-is-second-language-incidental-vocabulary-learning-a-metaanalysis/E38E3468FD2090B1FA3051051DE8E70C
- R9 Anki deck options (FSRS) — https://docs.ankiweb.net/deck-options.html
- R10 https://developers.cloudflare.com/pages/platform/limits/ ; R11 https://developers.cloudflare.com/workers/platform/limits/ ; R12 https://developers.cloudflare.com/workers-ai/platform/pricing/ ; R13 https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/ (some models Paid-only)
- R14 https://supabase.com/pricing ; R15 https://supabase.com/docs/guides/platform/free-project-pausing ; R16 https://supabase.com/docs/guides/platform/backups ; R17 https://supabase.com/docs/guides/auth/auth-smtp
- R18 NGSL 1.2 — https://www.newgeneralservicelist.com/new-general-service-list
- R19 NAWL 1.2 — https://www.newgeneralservicelist.com/new-academic-word-list
- R20 Piper licensing (engine vs each voice) — https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md
- R21 Workers AI data usage — https://developers.cloudflare.com/workers-ai/platform/data-usage/
- R22 Structured output is not quality validation — https://developers.cloudflare.com/workers-ai/concepts/decision-models/
- R23 KV expiration / consistency — https://developers.cloudflare.com/kv/api/write-key-value-pairs/ , https://developers.cloudflare.com/kv/concepts/how-kv-works/
- R24 KV pricing/limits — https://developers.cloudflare.com/kv/platform/pricing/ , https://developers.cloudflare.com/kv/platform/limits/
- R25 CEFR — https://www.coe.int/en/web/education/-/common-european-framework-of-reference-for-languages-learning-teaching-assessment-14

0.5 notes: R15 updated 22 Sep 2026 mentions a one-year restore window for paused
projects (supersedes an old 90-day note; verify on the account). R20 warns the Piper
engine licence is not each voice's licence.
