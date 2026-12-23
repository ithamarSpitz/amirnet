import { buildDailyPlan, type PlanTask } from "../core/planner";
import { evaluateSense } from "../core/mastery";
import { loadSpellingInput, parseSpellingTask, planSpelling, type LemmaOf } from "./spellingPractice";
import { GAME_MINUTES, planGameTaskId, type GameMechanic, type GameSkill } from "../games/gameTasks";
import { attemptSeed } from "../games/shuffle";
import {
  isRuleUnit,
  loadGrammarDays,
  planGrammar,
  withoutRuleAttempts,
  withoutRuleEvidence,
  type GrammarSource,
} from "./grammarTasks";
import { orderTokensOfRule, ruleTokenSense } from "../games/gameTasks";
import { generatedItemKind, skillForKind, skillStatus, type SkillAnswer, type SkillStatus } from "./wordSkills";
import type { ClozeSense } from "./generatedItems";
import type { EvidenceEvent } from "../core/mastery";
import { isServicePeriod, localDay } from "../core/time";
import {
  StoreError,
  type LearningStore,
  type PlanAttempt,
  type SeenFamily,
  type StoredPlan,
  type StoredTask,
} from "../data/learningStore";

const CHECK_MINUTES = 3;
const LEARN_MINUTES = 6;
const SERVICE_REQUEST_MINUTES = 60;
const POST_SERVICE_REQUEST_MINUTES = 360;

/** Says whether a task can be played with the content shown now. */
export type Playable = (taskId: string, seen: SeenFamily[]) => boolean;

/** Sense ids whose word a task shows (used to place same-day recalls). */
export type ShowsWord = (taskId: string) => string[];

/** Tasks that belong to their own learning day and are never carried forward. */
const OWN_DAY_KINDS: readonly string[] = [
  "same_day_recall",
  "day_assessment",
  "spelling_practice",
  "spelling_transfer",
  "game",
  "skill_practice",
  "grammar_lesson",
  "grammar_check",
];

/** Sense data by id over every pack the app can show (see `contentSenses`). */
export type SenseOf = (id: string) => ClozeSense | undefined;

/** Senses with evidence before this plan, the most recently studied first. */
export function studiedSenseIds(events: EvidenceEvent[]): string[] {
  return latestFirst(withoutRuleEvidence(events));
}

/** Rule units (`rule:<id>`) with evidence, the most recently answered first. */
function studiedRuleIds(events: EvidenceEvent[]): string[] {
  return latestFirst(events.filter((e) => isRuleUnit(e.senseId)));
}

function latestFirst(events: EvidenceEvent[]): string[] {
  const latest = new Map<string, number>();
  for (const e of events) latest.set(e.senseId, Math.max(latest.get(e.senseId) ?? 0, e.submittedAt.getTime()));
  return [...latest.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
}

export const SKILL_PRACTICE_MIN_WORDS = 3;
export const SKILL_PRACTICE_MAX_WORDS = 6;

/** Kind of a stored item from the shown packs; generated items resolve by their id. */
export type ItemKindOf = (itemId: string) => "choice" | "match" | "typed" | null;

export type WordStatuses = Map<string, { meaning: SkillStatus; spelling: SkillStatus }>;

/** Meaning and spelling status of every word that has a practice-eligible answer. */
export function wordStatuses(
  attempts: PlanAttempt[],
  now: Date,
  itemKindOf?: ItemKindOf,
): WordStatuses {
  const bySense = new Map<string, { meaning: SkillAnswer[]; spelling: SkillAnswer[] }>();
  for (const a of withoutRuleAttempts(attempts)) {
    // Games and other non-lesson slots are not skill evidence.
    const bar = a.taskSlotId.indexOf("|");
    const colon = a.taskSlotId.indexOf(":");
    const task = a.taskSlotId.slice(colon + 1, bar === -1 ? undefined : bar);
    if (task.startsWith("game:")) continue;
    // The independent check (`gen:rewrite:`) is a typed item, so it counts as spelling evidence.
    const itemKind =
      itemKindOf?.(a.itemId) ??
      generatedItemKind(a.itemId) ??
      (a.itemId.startsWith("gen:rewrite:") ? ("typed" as const) : null);
    const skill = skillForKind(itemKind);
    if (skill === null) continue;
    const answer: SkillAnswer = {
      opportunityId: a.opportunityId,
      phase: a.phase,
      outcome: a.outcome,
      confidence: a.confidence,
      aided: a.aided,
      submittedAt: a.submittedAt,
      itemKind,
      itemValid: a.outcome !== "invalid_item",
    };
    for (const id of a.senseIds) {
      let row = bySense.get(id);
      if (!row) bySense.set(id, (row = { meaning: [], spelling: [] }));
      row[skill].push(answer);
    }
  }
  const out: WordStatuses = new Map();
  for (const [id, row] of bySense) {
    out.set(id, { meaning: skillStatus(row.meaning, now), spelling: skillStatus(row.spelling, now) });
  }
  return out;
}

/**
 * The statuses a plan's focus task follows when played (pass as `focusOf` to
 * `exercisesForTask`). They are read as of the plan's start, the statuses the task was
 * planned from, so the items stay the same while the day is played (practice answers
 * given today do not turn a word's independent check into another item mid-task).
 */
export async function focusStatusesFor(
  store: LearningStore,
  planId: string,
  itemKindOf?: ItemKindOf,
): Promise<(senseId: string) => { meaning: SkillStatus; spelling: SkillStatus } | undefined> {
  const summaries = await store.listLearningDays();
  const plan = summaries.find((d) => d.id === planId);
  if (!plan) return () => undefined;
  const attempts = (await Promise.all(summaries.map((d) => store.listPlanAttempts(d.id)))).flat();
  const statuses = wordStatuses(attempts, plan.createdAt, itemKindOf);
  return (senseId) => statuses.get(senseId);
}

/** The statuses of every word as of now (all answers so far), for playing a focus task. */
export async function currentFocusStatuses(
  store: LearningStore,
  itemKindOf?: ItemKindOf,
): Promise<(senseId: string) => { meaning: SkillStatus; spelling: SkillStatus } | undefined> {
  const summaries = await store.listLearningDays();
  const attempts = (await Promise.all(summaries.map((d) => store.listPlanAttempts(d.id)))).flat();
  const statuses = wordStatuses(attempts, await store.serverNow(), itemKindOf);
  return (senseId) => statuses.get(senseId);
}

/**
 * The day's skill practice task: 3-6 studied words that need work, most in need first
 * (needs/needs, then needs in one skill, then a spelling not checked yet). Words with
 * both skills known, and words learned or assessed in this plan, are left out.
 */
export function planSkillPractice(input: {
  statuses: WordStatuses;
  /** Studied words, most recently studied first (also the tie-break). */
  studied: string[];
  excluded: ReadonlySet<string>;
  playable: (senseId: string) => boolean;
}): PlanTask | null {
  const ranked: { id: string; tier: number; at: number }[] = [];
  input.studied.forEach((id, at) => {
    const st = input.statuses.get(id);
    if (!st || input.excluded.has(id) || !input.playable(id)) return;
    if (st.meaning === "knows" && st.spelling === "knows") return;
    const needs = (st.meaning === "needs_practice" ? 1 : 0) + (st.spelling === "needs_practice" ? 1 : 0);
    ranked.push({ id, tier: needs === 2 ? 0 : needs === 1 ? 1 : 2, at });
  });
  ranked.sort((a, b) => a.tier - b.tier || a.at - b.at);
  const ids = ranked.slice(0, SKILL_PRACTICE_MAX_WORDS).map((r) => r.id);
  if (ids.length < SKILL_PRACTICE_MIN_WORDS) return null;
  return { id: `focus:${ids.join("+")}`, kind: "skill_practice", minutes: ids.length, dueAt: null, order: 0 };
}

const MECHANICS: Record<GameSkill, [GameMechanic, GameMechanic]> = {
  // Odd learning days: memory and order; even days: tiles and sort.
  vocabulary: ["memory", "tiles"],
  grammar: ["order", "sort"],
};

/** Words with one rule token after each word (the rest of either list follows). */
function interleave(words: string[], tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(words.length, tokens.length); i++) {
    if (i < words.length) out.push(words[i] as string);
    if (i < tokens.length) out.push(tokens[i] as string);
  }
  return out;
}

/**
 * The planner's game chooser: the day's mechanic of the skill first, then the other one.
 * Words come from senses studied before the plan (latest first), then from today's
 * surviving learned senses; never from the day's spelling tasks.
 */
function makeGameFor(
  senseOf: SenseOf,
  studied: string[],
  excluded: Set<string>,
  day: string,
  /** Order-game tokens of example sentences of taught rules, one per rule. */
  ruleTokens: string[] = [],
): NonNullable<Parameters<typeof buildDailyPlan>[0]["gameFor"]> {
  const resolve = (ids: string[]): ClozeSense[] => {
    const out: ClozeSense[] = [];
    const used = new Set<string>();
    for (const id of ids) {
      if (excluded.has(id) || used.has(id)) continue;
      used.add(id);
      const sense = senseOf(id);
      if (sense) out.push(sense);
    }
    return out;
  };
  return (skill, learnSenseIds, seq) => {
    const [odd, even] = MECHANICS[skill];
    const mechanics = seq % 2 === 1 ? [odd, even] : [even, odd];
    for (const mechanic of mechanics) {
      const seed = attemptSeed("game-plan", mechanic, seq, day);
      for (const base of [studied, [...studied, ...learnSenseIds]]) {
        const ids = mechanic === "order" ? interleave(base, ruleTokens) : base;
        const id = planGameTaskId(mechanic, resolve(ids), seed);
        if (id) return { id, kind: "game", minutes: GAME_MINUTES, dueAt: null, order: seq };
      }
    }
    return null;
  };
}

/** Finished means every task is done and the day's assessment has been marked. */
function isFinished(plan: StoredPlan): boolean {
  return plan.tasks.every((t) => t.status === "done") && plan.assessedAt !== null;
}

/** True when every study task is done but the day's assessment is not yet marked. */
function hasOpenAssessment(plan: StoredPlan): boolean {
  return (
    plan.assessedAt === null &&
    plan.tasks.some((t) => t.kind === "day_assessment") &&
    plan.tasks.filter((t) => t.kind !== "day_assessment").every((t) => t.status === "done")
  );
}

/**
 * Build the task list for the next learning day: unfinished tasks first, then due
 * reviews (real time), then new material. A task that cannot be played (a check with
 * no unseen exercise left) is neither planned nor carried forward.
 */
async function buildNextTasks(
  store: LearningStore,
  senseIds: string[],
  playable: Playable,
  carried: StoredTask[],
  shows?: ShowsWord,
  lemmaOf?: LemmaOf,
  senseOf?: SenseOf,
  seq = 0,
  itemKindOf?: ItemKindOf,
  grammar?: GrammarSource,
): Promise<{ id: string; kind: PlanTask["kind"]; minutes: number }[]> {
  const now = await store.serverNow();
  const day = localDay(now);
  const tasks: PlanTask[] = [];
  const taken = new Set<string>();
  const events = await store.listEvidenceEvents();
  const seen = await store.listSeenFamilies();

  carried
    .filter((t) => t.status === "pending" && !OWN_DAY_KINDS.includes(t.kind) && playable(t.taskId, seen))
    .forEach((t) => {
      tasks.push({
        id: t.taskId,
        kind: "prior_learner_action",
        minutes: t.minutes,
        dueAt: null,
        order: t.position,
      });
      taken.add(t.taskId);
    });

  senseIds.forEach((senseId, index) => {
    const evaluation = evaluateSense(
      events.filter((e) => e.senseId === senseId),
      now,
    );
    if (
      evaluation.state === "delayed_due" &&
      evaluation.nextCheckEarliest !== null &&
      evaluation.nextCheckEarliest.getTime() <= now.getTime()
    ) {
      const id = `check:${senseId}`;
      if (taken.has(id) || !playable(id, seen)) return;
      tasks.push({
        id,
        kind: "matured_assigned_check",
        minutes: CHECK_MINUTES,
        dueAt: evaluation.nextCheckEarliest,
        order: index,
      });
    } else if (
      // A word whose initial evidence failed (`learning`) or that failed a check after
      // verification (`relearning`) is taught again; no other task would ever move it on.
      evaluation.state === "unseen" ||
      evaluation.state === "learning" ||
      evaluation.state === "relearning"
    ) {
      const id = `learn:${senseId}`;
      if (taken.has(id)) return;
      tasks.push({
        id,
        kind: "unassigned_new_sense",
        minutes: LEARN_MINUTES,
        dueAt: null,
        order: index,
      });
    }
  });

  // Spelling practice and transfer; a failed read plans the day without them.
  let dueSpelling: string | undefined;
  if (lemmaOf) {
    try {
      const { errors, days } = await loadSpellingInput(store);
      const excluded = new Set<string>();
      for (const t of tasks) {
        const m = /^(?:learn|check|recall):(.+)$/.exec(t.id);
        if (m) excluded.add(m[1] as string);
      }
      const spell = planSpelling({ errors, days, lemmaOf, excluded });
      if (spell.practice) {
        tasks.push(spell.practice);
        if (spell.practiceDue) dueSpelling = spell.practice.id;
      }
      if (spell.transfer) tasks.push(spell.transfer);
    } catch {
      // plan without spelling tasks
    }
  }

  // Word-skill practice (DEC-37 item 04); a failed read plans the day without it.
  let skillPractice: PlanTask | null = null;
  if (senseOf) {
    try {
      const summaries = await store.listLearningDays();
      const attempts = (await Promise.all(summaries.map((d) => store.listPlanAttempts(d.id)))).flat();
      const openSenses = new Set(senseIds);
      const excluded = new Set<string>();
      for (const t of tasks) {
        const m = /^(?:learn|check|recall):(.+)$/.exec(t.id);
        if (m) excluded.add(m[1] as string);
      }
      skillPractice = planSkillPractice({
        statuses: wordStatuses(attempts, now, itemKindOf),
        studied: studiedSenseIds(events),
        excluded,
        // Play reads a focus task from one pack at a time: only words of the open pack
        // (whose data is also found) are offered, so the task can always be built.
        playable: (id) => openSenses.has(id) && senseOf(id) !== undefined,
      });
    } catch {
      // plan without skill practice
    }
  }

  // Grammar (DEC-36): without grammar data nothing is planned; a failed read plans without it.
  let grammarPlan: ReturnType<typeof planGrammar> | undefined;
  if (grammar) {
    try {
      const days = await loadGrammarDays(store);
      grammarPlan = planGrammar({ source: grammar, events, seen, days, seq, now });
    } catch {
      // plan without grammar tasks
    }
  }

  let gameFor: ReturnType<typeof makeGameFor> | undefined;
  if (senseOf) {
    const spellingSenses = new Set<string>();
    for (const t of tasks) {
      const sp = parseSpellingTask(t.id);
      if (sp) for (const id of sp.senseIds) spellingSenses.add(id);
    }
    const rules = grammar?.rules ?? [];
    const taughtRules = [
      ...new Set(
        studiedRuleIds(events)
          .map((id) => rules.find((r) => `rule:${r.id}` === id))
          .flatMap((r) => (r ? [orderTokensOfRule(r)[0]] : []))
          .filter((x): x is string => x !== undefined),
      ),
    ];
    const lookup: SenseOf = (id) => senseOf(id) ?? ruleTokenSense(id, rules);
    gameFor = makeGameFor(lookup, studiedSenseIds(events), spellingSenses, day, taughtRules);
  }

  const plan = buildDailyPlan({
    localDay: day,
    isSimulationDay: false,
    requestedMinutes: isServicePeriod(day) ? SERVICE_REQUEST_MINUTES : POST_SERVICE_REQUEST_MINUTES,
    tasks,
    shows,
    dueSpelling,
    seq,
    gameFor,
    skillPractice,
    grammar: grammarPlan,
  });
  return plan.tasks.map((t) => ({ id: t.id, kind: t.kind, minutes: t.minutes }));
}

async function startAfter(
  store: LearningStore,
  afterSeq: number,
  senseIds: string[],
  playable: Playable,
  carried: StoredTask[],
  shows?: ShowsWord,
  lemmaOf?: LemmaOf,
  senseOf?: SenseOf,
  itemKindOf?: ItemKindOf,
  grammar?: GrammarSource,
): Promise<StoredPlan> {
  const tasks = await buildNextTasks(
    store, senseIds, playable, carried, shows, lemmaOf, senseOf, afterSeq + 1, itemKindOf, grammar,
  );
  await store.startLearningDay(afterSeq, tasks);
  const saved = await store.getPlanBySeq(afterSeq + 1);
  if (!saved) throw new Error("saved plan could not be read back");
  return saved;
}

/**
 * Return the current learning day (the plan with the highest seq), creating day 1 when
 * there is none. On a new calendar day the next learning day starts: with the unfinished
 * tasks first when the current day is unfinished, or fresh when it is finished.
 */
export async function planCurrent(
  store: LearningStore,
  senseIds: string[],
  playable: Playable = () => true,
  shows?: ShowsWord,
  lemmaOf?: LemmaOf,
  senseOf?: SenseOf,
  itemKindOf?: ItemKindOf,
  grammar?: GrammarSource,
): Promise<StoredPlan> {
  const now = await store.serverNow();
  const current = await store.getCurrentPlan();
  if (!current) return startAfter(store, 0, senseIds, playable, [], shows, lemmaOf, senseOf, itemKindOf, grammar);
  if (current.localDay === localDay(now)) return current;
  // A day whose study tasks are done but whose assessment is open stays current across
  // midnight: the assessment (session `day:<planId>`) must be finished first.
  if (hasOpenAssessment(current)) return current;
  return startAfter(store, current.seq, senseIds, playable, current.tasks, shows, lemmaOf, senseOf, itemKindOf, grammar);
}

/** Alias kept for callers that still use the old name. */
export const planToday = planCurrent;

/**
 * Start the next learning day on request, even on the same calendar date. Refuses
 * (`out_of_order`) while a task of the current day is still pending. Due reviews use
 * real time, so no interval is shortened.
 */
export async function startNextLearningDay(
  store: LearningStore,
  senseIds: string[],
  playable: Playable = () => true,
  shows?: ShowsWord,
  lemmaOf?: LemmaOf,
  senseOf?: SenseOf,
  itemKindOf?: ItemKindOf,
  grammar?: GrammarSource,
): Promise<StoredPlan> {
  const current = await store.getCurrentPlan();
  if (!current) return startAfter(store, 0, senseIds, playable, [], shows, lemmaOf, senseOf, itemKindOf, grammar);
  if (!isFinished(current)) throw new StoreError("out_of_order", "current learning day is unfinished");
  return startAfter(store, current.seq, senseIds, playable, [], shows, lemmaOf, senseOf, itemKindOf, grammar);
}
