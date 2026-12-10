# 12 — Open-answer evaluation, AI security and quotas

Source: SPEC v0.11 §12, §12.1 (B03).

## §12 Open-answer evaluation

- Lock the local filter and rubric version **before** building the holdout.
- The blind sample represents the whole pipeline and also the input routed to AI;
  stratify: translation directions, sentence/paragraph/essay, levels, natural Hebrew,
  spelling errors, negation, rare correct answer, off-topic, uncertainty, wrong
  explanation even when the score is right.
- Separate rubrics per level; two raters with dispute resolution; never infer quality
  from high raw agreement or valid JSON. No real material before privacy approval.
- 900 items is a planning estimate, not a promise of statistical power in every
  stratum; FA/FN measured with denominators from independent truth and confidence
  bounds. With zero errors, at least 149 decided truly-wrong items for a one-sided 95%
  upper bound of ≤2%, and at least 59 decided truly-correct for 5%; coverage ≥90%
  checked separately (decide before the test whether estimate or lower bound).
- Results are not pooled beyond the skill level the model is allowed to decide.
- Feedback explains accurately in Hebrew; structured output does not prove
  correctness. An alternative is tested at the same difficulty and production type.
- If no suitable evaluator exists: no decision, and no passing based on it.
- **A/Q12:** a qualified human is an allowed candidate only for free, with no
  identifying details, with the client's explicit approval before handover, and
  subject to rubric, reliability check, availability, handling commitment and deletion.
  Do not assume such a person exists; never send automatically. On refusal or
  unavailability: a verified automatic path / equivalent alternative, or a blocker.
  Prevent storage of the text by the evaluator in unapproved stores and require
  deletion by the same original date; no plain email or saved file without a proven
  deletion solution. Recipient details, consent and operation still need a feasibility
  check.

### AI security

- The model has no DB write permission; it receives `task_id`, a server-verified
  rubric version, minimal text without identifiers; its answer is an **untrusted
  proposed decision.**
- Separate fixed instructions from content; validate schema and validity; no active
  HTML output, rubric change, irrelevant instructions to the learner, retrieval or
  arbitrary network tools.
- Uncertainty is not approval. No raw prompt/response in logs; a provider error never
  duplicates evidence.

### Quotas

- **Workers AI: 10,000 neurons/day Free, UTC reset.** Proposed internal budget 8,000,
  not a commitment. 120B at 2k+2k per the 0.5 rate ≈ 200 neurons = 40 calls/day; 900
  calls alone ≈ 23 budget-days without retry/learning.
- Before setting a date, measure real usage including reasoning, Hebrew output, errors
  and retries. Separate trial budget from learning budget; never buy credits.
- Atomic server counter with worst-case reservation, `job_id`, bounded retry, queue
  age, gate time and expiry; no automatic double credit on a timeout that may have been
  counted.
- Another model only after independent PASS, not a blind fallback. If Free is not
  available, stop calls and show an alternative/blocker.
- **Workers Free 10 ms CPU per request:** process short computations / batches or
  suitable RPC, measure p99 and failure rate, do not assume the average suffices.

## §12.1 Certification protocol per permission — B03

- 900 is not a binding budget. Candidate six permissions: translation EN→HE, HE→EN,
  independent restatement, sentence, paragraph, essay. Merge strata only with
  justification measured in advance, not after a failure.
- Sampling unit: independent task family; train/dev/holdout split by family; two
  blind judges; dispute resolution.
- FA/FN errors on decided wrong/correct truth; separate coverage per truth group;
  non-decision; input forbidden to send; judge disagreement; full pipeline and AI
  remainder. Wrong feedback measured separately even if the decision is correct.
- Fix confidence bounds, coverage measure and version-disqualification policy in
  advance.
- With zero errors, 149 negatives and 59 positives decided per permission give
  one-sided 95% bounds of ≤2% and ≤5%; six permissions = 1,248 decisions, not 900.
  Assuming 90% coverage per truth group, minimal rounded plan 6 × (166 + 66) = 1,392
  inputs, not a promise of coverage or power. If a joint confidence claim over 12
  bounds is needed, Bonferroni α = 0.05/12 gives 272 + 107 per permission = 2,274
  decisions, 2,532 inputs assuming coverage. This is a sensitivity scenario, not a
  final choice.
- At 200 neurons/call and 8,000/day: 1,248 calls ≥ 32 quota days, 1,392 ≥ 35; 2,274 ≥
  57; 2,532 ≥ 64. The remainder sample must stay representative if part is checked
  locally. Two 3-minute reviews for 1,248 = 124.8 person-hours, before dispute
  resolution. **No proven available raters.**
- A permission failure blocks only it and the gate depending on it; no unverified
  fallback. Changing provider/model/rubric/filter requires regression tests and a
  re-certification criterion; if evidence is disqualified after TTL, a new task with
  no text recovery and no re-locking of an already-unlocked achievement.

### Queue (E)

λ = 60 jobs/day, μ = 40, a 3-day outage creates 180 jobs and then grows by 20/day; if λ
drops to 20, clearing takes 9 days. "Wait" is not a solution when λ ≥ μ. Measure
throughput, age of gate-blocking jobs, time to expiry and exam target; priority by
risk and age without starvation; stop allocating new jobs that need a checker when
there is no capacity, without changing the mastery requirement. Other activities
allowed per Q10. Do not show a date estimate when the target is missing.
