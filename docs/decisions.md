# Repository decisions

The user delegated the open product and technical decisions to this repository on
2026-12-10 ("You can decide it yourself… it must be free, and you should pick easy tools
that can work"). Each entry closes something the translated spec (`docs/spec/`) leaves
open. Binding client decisions (tag **A** in the spec) are **not** reopened here.
Format: decision — one-line rationale. Spec references in brackets.

## Product

- **DEC-01 Release model.** Build one product, released when the whole approved route
  (DEC-07) and its content pass QA; there is no shortened route for the learner. —
  Q11 (A) requires every country and its inventory ready before use. [§1, §4.4, §13.4]
- **DEC-02 Start-date target.** Aim for learning start on 2026-12-26 (START-WINDOW) but
  treat it as at risk: the product does not exist yet and content must be produced
  first. If release cannot happen by then, report the measured gap rather than cut
  gates. — START-WINDOW is a latest-useful date, not a readiness proof. [§0.2, §13.2.2]
- **DEC-03 Languages.** UI is Hebrew right-to-left; English learning content is
  left-to-right with `lang="en"`. All Hebrew text (UI strings, glosses, explanations,
  story text, feedback) lives only in resource files: `src/locales/he/**` for UI and
  `content/**/he/**` for learning content. Code, comments, docs and commit messages stay
  English. — Settled by the user; keeps Hebrew out of everything else. [§1, §7]
- **DEC-04 No AI in v1.** No AI API calls at runtime or in the pipeline the app calls.
  Feedback comes from local deterministic checks only. Cloudflare Workers AI stays a
  later option that needs the user's yes. — The user said no AI API; W03 allows
  deterministic feedback. [§12]
- **DEC-05 Open writing.** Sentence-level writing and translation tasks with a closed,
  QA-checked set of accepted answers and patterns are graded deterministically and may
  produce mastery evidence. Paragraph and essay tasks are practice: deterministic checks
  (word count 90–120, spelling against the word list, required targets, known error
  patterns), self-correction and comparison with a model answer; they never produce
  pass/fail evidence. No country gate depends on paragraph or essay evidence. — §12: with
  no QA-passed checker there is no decision; a permission failure blocks only the gate
  that depends on it, so no gate depends on it. [§12, §12.1, W01–W07]
- **DEC-06 Human rater.** None. No answer text leaves the system. — Q12 allows a free
  rater only if one exists; none is available. [§12, Q12]
- **DEC-07 Route size.** Four countries, in this order: Switzerland, England, Italy,
  Japan. Each country has several internal story chapters. The mandatory vocabulary pool
  is about 600 entries (≈900 senses) from NGSL 1.2 and NAWL 1.2, minus entries the
  placement diagnosis shows the learner already knows. — Appendix G: few countries with
  internal chapters; 600 entries over 3–5 countries finished before 28 Feb at 4 min/sense
  in the synthetic runs. The prototype already has these four country themes; Switzerland
  is the approved baseline (UX-APP-01). [§6, App. G]
- **DEC-08 Story (UX-FINAL).** One fixed story: an old English-language travel journal
  leads the learner through the four countries; each country has an opening, 3–5
  chapters of short learning stations, a summary task, a gate test and a saved journal
  page. Chapters stay open once unlocked. — Matches §6 and the approved v0.3 baseline
  without inventing new mechanics. [§6, §14]
- **DEC-09 Exam date and target.** Exam date, simulation day and reminder time are
  settings in the UI. With no exam date the planner says the risk cannot be estimated
  (Q10b). 134+ stays a personal target; no institution is chosen and no score or
  exemption chance is shown. — INSTITUTION is only needed for an institutional
  determination, which nobody asked for. [§2, §3.3, §8]
- **DEC-10 Exam profile.** Ship one versioned profile record: core 23 questions /
  39 minutes (positions 1–6), plus either two experimental sections or a 12-minute
  writing task. Speaking is not included. — Matches NITE guidance checked in the spec;
  no basis to add speaking for Feb–Mar 2027. [§2.1]

## Content production

- **DEC-11 Content authoring (superseded in part by DEC-29).** Content (senses,
  glosses, contexts, exercise families, distractors, story text, simulations) is
  written at build time in versioned JSON files and checked by deterministic validators
  (schema, uniqueness of keys, family separation, licence fields, Hebrew only in `he`
  files, word-list coverage). Who writes and who reviews: DEC-29. [§4, §13]
- **DEC-12 Original items only.** No NITE question, transcript or key is copied or
  imitated item-by-item; simulations are original items that follow the published
  structure. — NITE terms restrict copying. [§4.1, A01]
- **DEC-13 Audio.** Pre-generate English audio at build time with Piper TTS, using only
  voices whose model card allows redistribution; pack clips per country with an offsets
  index. No runtime TTS. — Free, consistent pronunciation, stays within Pages file limits.
  [§4, background part 18]
- **DEC-14 Images.** Realistic photos only from Wikimedia Commons with a licence that
  allows reuse, recorded in an attribution manifest; a readable text fallback when an
  image fails to load. — Free and licence-traceable. [§6, §7]

- **DEC-29 Content QA by the harness (2026-12-10, user decision).** The user's words:
  "You must change the spec. The harness itself should check the work over there. You
  have like the coder and the viewer, and they doing everything themselves." Content is
  written by harness coder agents at build time, one batch of words per task brief, from
  the free licensed lists (NGSL 1.2, NAWL 1.2; licences recorded in the pack manifest).
  Every content task has `review: true`, and the harness's independent reviewer must be
  a separate session from the writer (DEC-38: provider does not matter). That review plus the deterministic validators
  (S01-T10 content validator, sample-pack checks) replaces the spec's "qualified human
  QA", editor-throughput measurement and person-hour budget. The rule "no reliable
  reviewer = blocker" is removed. The in-app "report a problem" flag stays: a flagged
  item is withdrawn without counting as a learning failure. No AI runs in the app: content
  is generated offline and committed as data (DEC-04 holds). — The harness review
  runs in a separate session (DEC-38); no re-review is needed when the reviewer's
  provider is the writer's. [§4.3, §13, §13.5, App. A]
- **DEC-30 Word selection and review gating (2026-12-11, operator for the user).** The
  mandatory pool (DEC-07, about 600 entries) is NGSL 1.2 ranks 1501–1950 (450 entries)
  plus about 150 NAWL 1.2 entries, split by rank across the four countries. Switzerland:
  NGSL ranks 1501–1612 in five batches, plus NAWL ranks 1–60 in a sixth batch that keeps
  at most 38 entries useful to a general academic reader. England, Italy and Japan take
  the next ranges (NGSL 1613–1725, 1726–1837 and 1838–1950; NAWL 61–120, 121–180 and
  181–240). Every source entry in a batch's range is recorded as included (with its
  sense ids) or excluded with a reason (too basic or technical for the exam, offensive,
  or a duplicate). Source files and licence (CC BY-SA 4.0): `content/sources/`. Every
  batch and story file carries `review_status`: it is `pending_cross_provider` when
  written and becomes `passed` only after an independent review (a separate session, DEC-38) passes; the app
  shows only `passed` content (pending content only with
  `VITE_SHOW_PENDING_CONTENT=true`, for local checks) and falls back to the sample pack
  when none has passed. Audio (DEC-13) and images (DEC-14) come in a later sprint. —
  Ranks above 1500 match the exam's intermediate-to-advanced level.

- **DEC-31 Simulations v1 scope (2026-12-11, operator-approved).** Sprint 7
  builds the six core sections only (23 questions, 39 minutes). Experimental sections
  need listening audio (Piper, content sprints) and the writing tail stays on the
  Writing screen; both join the simulation later, and v1 results are labelled core
  only. The test bank is separate from practice: `content/simulations/<bankId>.json`
  with Hebrew explanations in `content/simulations/he/`, ids starting `sim-`, the same
  `review_status` gate as DEC-30. Seed inventory `bank-v1`: per level (1–3) three
  sentence-completion, one reading and two restatement sections, enough for one fresh
  simulation on any path; when inventory runs out the app says so and never repeats a
  section. Branching `branch-e1` (E): first section medium; cumulative rate over all
  closed sections with unanswered in the denominator; below 50% down, above 80% up.
  Server deadline per section from `sim_now()`; a refresh resumes with the same
  deadline. Readiness needs the learner's desktop confirmation plus a fine pointer;
  pause, more than 30 seconds offline (E), device, aid or exposure disqualify it
  without deleting practice. Minimum for a readiness conclusion: 3 valid readiness
  simulations (E). No readiness % and no estimated score. Simulation obligations and
  debts (§8.1 Q06) and the weekly report move to sprint 11 (operations); in sprint 7
  simulations are reached from the navigation. — Keeps the sprint inside one week of
  work and away from audio.

- **DEC-32 Per-item review gate (2026-12-13, operator for the user).** Replaces DEC-30's
  per-batch flip for go-live. In the latest Codex round, every item it read with no
  finding counts as reviewed. Each item with an open finding is listed in its batch under
  `excluded_by_review` (`{ id, finding }`) and never shown; a sense that then lacks the
  minimum (three families, one recall and one comprehension exercise) is hidden with its
  exercises and rules. The batch then flips to `passed`. `bank-v1` works the same way by
  section. Findings about missing senses (coverage) exclude nothing and stay open. Fixed
  items return through a later re-review. Writing stays hidden (`VITE_SHOW_WRITING`)
  until the drafts client passes. — Caveat: Codex lists at most five findings per unit,
  so "no finding" means not flagged in that round, not that every item was checked; each
  round so far found new item-level problems. Gets reviewed content to the user tonight.
  Closed the same day (operator): one uncapped Codex sweep per batch and per bank-v1
  listed every faulty item (each reported CHECKED equal to its item count); every flagged
  item is excluded (`sweep-2026-12-13-*` finding ids), so "no finding" now means checked
  clean. A unit the sweep did not finish would return to `pending_cross_provider`.

- **DEC-33 Per-question bank gate (2026-12-14, operator for the user).** Refines DEC-32 for
  `bank-v1`. `excluded_by_review` lists question ids. A section stays usable when at most
  one of its questions is excluded; it is then served without that question and its time
  limit scales with the questions kept (4→3 questions: 4→3 min; reading 5→4: 15→12 min;
  restatement 3→2: 6→4 min), and scoring counts the questions actually allocated. A
  section with two or more excluded questions is held back. An entry naming a section id
  still holds back the whole section.
- **DEC-34 Reviewer independence, amending DEC-29 and DEC-30 (2026-12-15, user decision
  via the operator).** The user's rule is a coder plus a separate viewer; "different
  provider" was the operator's stricter reading. The user's words on the Codex reset
  credit: "We wont reset codex now. Continue your work". From now on (amended by
  DEC-38: provider does not matter): the reviewer works in a separate session (a fresh agent process, never the implementing session or
  attempt resumed). The run guard stops any review that is the implementer's own
  session or attempt. `review_status: passed` may follow either kind of review; the
  field name `pending_cross_provider` stays. Sprint 8 (from S08-T1's Journal fix) and
  the ch-b02/b06 sweep run Claude-only on this basis while Codex, Cursor and agy are
  out. A Codex second-opinion re-sweep of the six ch batches follows after 2026-12-20.
- **DEC-35 Learner feedback v10 (2026-12-17, spec owner's change request via the
  operator).** The learner, who also wrote the spec, sent ten items
  (`amirnet-source/feedback-v10/feedback-v10.md`, outside this repository; her
  screenshots stay out of the public repository). They are adopted as requirements:
  01 a variety of creative games (memory, matching, sorting, story missions) in every
  daily plan, part of the journey theme; 02 the visual design follows the colourful v0.2
  references and the approved v0.3 prototype (spec v0.11, Appendix C) as the baseline,
  country colour palettes, illustrated guide, progress displays, desktop and mobile;
  03 choice options shuffled per attempt, stable within the attempt (also after refresh
  or resume), graded by option id; 04 a second written recall of each new word later
  the same day, not immediately after any exposure of the word, in addition to the
  delayed checks; 05 recurring spelling-error patterns across sessions, treated as
  hypotheses until repeated, with rule explanations and targeted practice, keeping only
  non-reconstructive error categories (the retention of original written answers is
  unchanged); 06 an end-of-day assessment as the last required activity, with fresh
  items on the day's words and independent written recall; the plan is complete only
  after it; 07 assessments (the short diagnostic and the end-of-day assessment) save
  progress and resume at the same question after navigation, refresh or reopening;
  retry is safe and never double-records or reports a failed save as saved; 08 a daily
  report right after the assessment, separating same-day results from long-term
  mastery; 09 after the report, "practise this day again" (new questions, weak areas
  first) or "start the next learning day" at once; learning days are separate from
  calendar dates, several may be done in one calendar day, and no required review,
  memory-check interval or country gate is shortened or skipped. This replaces the
  rule "extra practice after the plan: only material already allocated, not new
  mandatory units" and "finishing the plan shows a completion message, not a daily
  report" (`docs/spec/03-learner-journey-and-planning.md`); 10 a Progress tab with
  cumulative progress, assessment results, improvement over time, error patterns and
  past daily reports; Readiness and weekly reports stay. Order of work: 07, 03, the
  daily flow (04, 06, 08, 09, 10), 05, 01, 02; then Italy.
  Amendment (operator, 2026-12-18): the packs hold almost no grammar items and no
  grammar rules, so item 01's grammar games use word order and word classes only.
  Backlog: a separate grammar-rules content sprint (original rules and items for
  rule-based grammar games) after S13; the operator raises its timing with the user.
- **DEC-36 Grammar rules before Italy (2026-12-18, operator for the user).** The
  grammar-rules content sprint (sprint 14g) runs before Italy, because the learner is on
  Switzerland and Italy is two gates away. Scope: grammar units for Switzerland and
  England in the spec §4.2 order, split by the operator: Switzerland ch-g01 parts of
  speech and word order, ch-g02 tenses, ch-g03 agreement, prepositions and
  collocations; England en-g01 linking words, en-g02 passive and modality, en-g03
  comparatives and negation; Italy and Japan later take stages 6-7. A grammar rule is
  its own evidence unit `rule:<ruleId>` (mastery and spaced checks as for senses); it is
  never a pack sense, so the vocabulary gate, dictionary and word counts do not change.
  Rule examples are correct sentences only, so games may reuse them. Each item passes
  the DEC-32 gate: Codex writes the units and an independent session sweeps every item (DEC-38).
  The gate's grammar condition stays met in this sprint; making it real is a
  later decision. Run: Codex implements, Claude reviews in a separate session, from
  2026-12-20 11:39 after the Codex re-sweep of the six ch batches; Claude stays under
  the 70% weekly guard until 2026-12-22 00:00.
- **DEC-37 Learner feedback v11: daily practice fixes (2026-12-21, operator for the
  user).** The learner sent four fixes for the daily practice tasks and the daily report
  (`amirnet-source/feedback-v11/SPEC1-daily-practice-fixes.he.md`, outside this
  repository). Simulation rules, delayed checks and country gates stay. Adopted, with
  the doc's acceptance tests as tests (sprint 15):
  01 practice comes in sets of 10 questions in a row with a "question N of 10" counter,
  feedback and then the next question; progress is saved after each answer and a set
  resumes at the next question; home only at the end of a set or on deliberate exit.
  Sets hold the learn, check, recall and spelling items of the plan in plan order;
  games, the day assessment and simulations stay as they are. If the plan runs out
  mid-set, the set is filled with meaning practice of today's words; with none left, the
  last set is shorter.
  02 after 2 wrong unaided typed answers in a row for a word (the typed practice item
  right after a learn task counts; hinted answers do not), a helper question shows the
  English word and asks for its Hebrew meaning; then 3 questions on other words; then an
  unaided writing of the word. The helper is aided, never a success, and restarts the
  wrong count.
  03 2 correct unaided writings in a row of a word in one learning day (across sets and
  reloads; the learn-task practice item and hinted answers do not count; an error resets
  the streak; meaning questions and other words do not change it) end writing practice
  of that word for the day, including items already planned. Delayed checks are evidence,
  not practice: they are exempt and are never replaced by the streak.
  04 the daily report shows per word a meaning status and a spelling status, each
  "knows", "needs practice" or "not yet checked", with totals that count each word once
  per measure, and a "focus next" that drives the next practice. Meaning evidence comes
  from choice and match items, spelling evidence from typed items (a gloss-cued typed
  recall counts for spelling only). "Knows" = the skill's part of the spec 05 mastery
  rule is met: one valid independent initial evidence of that skill (correct, not
  guessed, unaided, valid item), and no later failure in that skill (delayed checks keep
  their timing). "Needs practice" = unaided evidence exists but the rule is not met, or
  the latest unaided answer of that skill was wrong or guessed. "Not yet checked" = no
  unaided answer of that skill. A stored combined score is never read as either skill.
  Edge cases (the learner's proposal, accepted by the operator as the default): a helper
  and a rewrite each take one of the 10 places; if a set ends first, the next step and
  the remaining gap carry to the next set, also on the next day; an item dropped by 03
  is replaced to keep 10 questions, the longest-waiting word first, never shortening the
  3-question gap. Run: any provider implements or reviews; the review is always a separate
  session (DEC-38).
- **DEC-38 Reviewer independence is per session, not per provider, amending DEC-29,
  DEC-30 and DEC-34 (2026-12-21, user decision via the operator).** The user's words: "I
  don't think there is a problem with any agent reviewing its own job. I mean, if it's
  the same agent, it's a problem, but if it's the same provider, I don't think there is
  any problem." The "different provider" rule was the operator's reading, not the
  user's, and is removed everywhere. The reviewer must be a separate session or run (a
  fresh agent process, never the implementing session or attempt resumed); which
  provider implements or reviews does not matter, and no provider is preferred, required
  or blocked for review on that ground. The run guard keeps only the same-session and
  same-attempt stop. `review_status: passed` follows any such review; the field value
  `pending_cross_provider` keeps its name for compatibility.

## Technology

- **DEC-15 Front end.** A static PWA: TypeScript, React, Vite. Unit tests with Vitest,
  linting with ESLint, type checks with `tsc`. — Widely known, simple tooling, free
  static output.
- **DEC-16 Hosting (revised 2026-12-10).** GitHub Pages from a public `amirnet`
  repository on the user's existing GitHub account, deployed by a GitHub Actions
  workflow; Vite `base` is `/amirnet/`. — No new account (`gh` is already signed in on
  the VM), same setup as BookNook; free Pages needs a public repository, which is safe
  because the repository holds no secrets (the Supabase anon key is public by design and
  RLS protects the data) and the Hebrew source spec stays outside it. Replaces
  Cloudflare Pages. Creating the repository waits for the user's yes.
- **DEC-17 Back end.** Supabase Free: email/password Auth (open sign-up with email
  confirmation, DEC-28), Postgres
  with RLS on every table, SQL functions (RPC) for every state change, pg_cron for
  scheduled jobs, one Edge Function for Web Push. No Cloudflare Workers, no KV, no
  Durable Objects. — One free provider covers auth, data, permissions and scheduling,
  which is the fewest moving parts.
- **DEC-18 Draft vault (closes "vault provider").** Drafts are stored as AES-GCM
  ciphertext; a per-draft key lives in a separate Postgres table that is excluded from
  backups. Server functions deny every read, write and key release from `expires_at`
  (created_at + 30 days); a pg_cron job every 5 minutes hard-deletes expired keys and
  ciphertext. Offline: the browser keeps only ciphertext in IndexedDB; the key is held in
  memory during an online session only; a draft reopens after the network returns
  (DRAFT-REOPEN). — Avoids KV's 60-second expiry limit (B01); server-side denial enforces
  expiry even if the cron lags or the project is paused. [§10.1, Q07, Q09]
  Addendum (2026-12-13, Codex review fix): `expires_at` is created_at + 720 hours. The
  purge deletes the key and every ciphertext version but keeps the `drafts` row as a
  contentless tombstone, so a retry of the same slot can never start a fresh 30 days
  (spec §10: TTL is never extended by retry); it returns the number of drafts whose
  content it deleted. This supersedes S06-T1 Decision 3's "deletes drafts (cascade)".
- **DEC-19 Email (revised again 2026-12-10).** No custom SMTP. Sign-up needs no email
  (confirmation is off, DEC-28). Supabase's built-in sender reaches only the project's
  team members, so for everyone else the operator resets a forgotten password on
  request; the reset screen tells users to ask the person who invited them if no email
  arrives. — Nothing extra to set up or own; the users are people the user knows.
- **DEC-20 Reminders.** Web Push with VAPID; pg_cron runs every 5 minutes and calls the
  Edge Function, which sends at most one reminder per learner, local day
  (Asia/Jerusalem) and logical device, only while today's plan is incomplete, with a TTL
  that ends at the next local midnight. — Meets Q14 with free components. [§11]
- **DEC-21 Backups (revised 2026-12-10, user decision).** No backup workflow, no
  second repository and no restore drill. The user's words: "I want only one repo. I
  don't want 2 repos." and "We don't need backup in this way". Data lives only in the
  Supabase project. — The user's call; it drops the spec's RPO ≤ 24 h requirement (Q13,
  FR-014), recorded as RISK-04.
- **DEC-22 Spaced repetition.** `ts-fsrs` with a pinned version and desired retention
  0.90 for scheduling only; mastery evidence and the country gate are a separate
  module. — §5 requires the split.
- **DEC-23 Time.** All events stored in UTC with server timestamps; the study day,
  reminders and plan use Asia/Jerusalem; delayed checks are measured in elapsed time
  (≥24 h and ≥72 h); the device clock never decides a gate. — §5.4, X2-09.
- **DEC-24 Testing without accounts.** Until the user creates accounts, all logic that
  does not need the cloud (planner, mastery rules, FSRS wrapper, exam profile, content
  validators, draft crypto) is pure TypeScript tested with Vitest. SQL migrations are
  written and checked later against a local Postgres. — Lets work start now with no
  account and no cost.
- **DEC-26 Database tests (2026-12-10).** SQL lives in `supabase/migrations/` (the
  Supabase CLI layout, deployed later with `supabase db push`). Tests load every
  migration into PGlite (Postgres compiled to WASM, an npm dev dependency) after a small
  stub of Supabase's `auth` schema, roles and default grants, and run as two synthetic
  learners and as `anon`. No Docker, no account, no network. `pg_cron` is not available
  in PGlite, so cron schedules go in their own migration, outside the tested set. —
  Simplest free way to prove RLS and RPCs in every harness worktree; verified on the VM
  (RLS isolation, forged-owner insert and anon read all denied).
- **DEC-27 Writes and grading (2026-12-10).** Tables grant the learner `select` only,
  under RLS; every change goes through a `security definer` SQL function that takes the
  user from `auth.uid()` and the time from the server's `now()`. Answers are graded on
  the device by the deterministic local checks (DEC-04), and the function records the
  outcome with server times; answer text is not sent. — With open sign-up (DEC-28) a
  user could still fake only their own results, which affect nobody else (no rankings or
  shared scores); this keeps answer text off the server and
  the device clock out of every timestamp. [§5 time contract, B05, B07]

- **DEC-28 Open sign-up (2026-12-10, user decision).** The user's words: "It's better
  to have open sign up that everybody can sign up." This replaces spec §1 "one learner"
  and FR-001's "no public sign-up". Anyone can create an account with email and
  password and is signed in straight away (email confirmation off, revised 2026-12-10,
  because the built-in sender reaches only team members). Every table is
  already per user under RLS (DEC-27, S02-T8), and nothing is shared between users.
  Supabase Auth rate limits (sign-ups, sign-ins, emails per hour) are set in the
  Supabase dashboard by the operator at go-live; no CAPTCHA for now. With confirmation
  off, Supabase reports an address that is already registered, so sign-up says so and
  offers sign-in (acceptable for a known group of users). No privacy notice (revised
  2026-12-10, user decision: "You don't need a privacy policy or stuff like that.
  Nobody that I don't know will use this app."). — Built in sprint 3 (S03-T13, sign-up
  screen only); per-user data needs no schema change.

## Ownership and accounts

- **DEC-25 Accounts (revised 2026-12-10).** The user owns every account. Only two are
  needed: the existing GitHub account (one public `amirnet` repository, not created yet)
  and the free Supabase project the user created on 2026-12-10 (ACCOUNT-OWNER). Nothing is created without the user's yes; secrets never go
  into the repository, briefs or chat. — Spec and KICKOFF rule.

## Deliberate deviations and risks to report

- **RISK-01** Content QA by harness agents (DEC-29) has no human linguist in the loop.
  Mitigation: a writer and an independent reviewer (a separate session of any
  provider, DEC-38), the
  deterministic validators, and the learner's "report a problem" flag, which withdraws an
  item without counting as a learning failure.
- **RISK-02** 2026-12-26 is very unlikely for a QA-complete four-country route; the
  realistic plan is foundation and engine first, then content batches.
- **RISK-03** Free-tier limits (Supabase pausing after a week idle, Supabase built-in
  email caps and recipient rule, GitHub schedule delays) stay unverified until the accounts exist.
- **RISK-04** No backups (DEC-21, user decision 2026-12-10). Losing or corrupting the
  Supabase project loses all progress; as understood today, the Free plan offers no
  downloadable automatic backups. Deviates from the spec's RPO ≤ 24 h (Q13, FR-014).
  Mitigation within the decision: no destructive migrations without review, and the
  user may export data manually from the Supabase dashboard at any time.
- **RISK-05 (closed 2026-12-10, user decision).** Was: open sign-up without CAPTCHA or
  privacy notice. Closed because only people the user knows will use the app ("Nobody
  that I don't know will use this app."). The Auth rate limits the operator sets at
  go-live stay.
