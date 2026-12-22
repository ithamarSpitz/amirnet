// Grammar tasks of a learning day (DEC-36, spec §4.2): a lesson on the next rule, a delayed
// check of taught rules, and a lesson again after a recurring error. Task ids:
// `glesson:<ruleId>`, `grelesson:<ruleId>`, `gcheck:<ruleId>`. The evidence unit of a rule
// is `rule:<ruleId>`; it never reaches vocabulary views (see `isRuleUnit`).
import type { Exercise } from "../content/exercise";
import type { GrammarRule } from "../content/grammar";
import { evaluateSense, type EvidenceEvent } from "../core/mastery";
import type { PlanTask } from "../core/planner";
import type { LearningStore, PlanAttempt, SeenFamily } from "../data/learningStore";
import type { TaskExercise } from "./taskExercises";

export const GRAMMAR_LESSON_MINUTES = 6;
export const GRAMMAR_CHECK_MINUTES = 2;
export const MAX_GRAMMAR_CHECKS = 2;
/** After a re-lesson on learning day s, the next one may come on day s + this. */
export const RELESSON_GAP_DAYS = 3;

export type GrammarKind = "lesson" | "relesson" | "check";

/** The grammar data planning needs, passed from the shell like the sense lookup. */
export type GrammarSource = {
  /** Shown rules of the current country, in pack order (new lessons come only from here). */
  current: GrammarRule[];
  /** Shown rules of every open country, in pack order (checks and re-lessons). */
  rules: GrammarRule[];
  /** Shown grammar exercises of those rules. */
  exercises: Exercise[];
};

const UNIT_PREFIX = "rule:";

/** True for the evidence unit of a grammar rule (`rule:<ruleId>`). */
export function isRuleUnit(id: string): boolean {
  return id.startsWith(UNIT_PREFIX);
}

/** The one place vocabulary views drop `rule:` evidence. */
export function withoutRuleEvidence<T extends { senseId: string }>(events: T[]): T[] {
  return events.filter((e) => !isRuleUnit(e.senseId));
}

/** The one place vocabulary views drop attempts on a rule (an attempt may name several units). */
export function withoutRuleAttempts<T extends { senseIds: string[] }>(attempts: T[]): T[] {
  return attempts.filter((a) => !a.senseIds.some(isRuleUnit));
}

export function parseGrammarTask(taskId: string): { kind: GrammarKind; ruleId: string } | null {
  const m = /^(glesson|grelesson|gcheck):(.+)$/.exec(taskId);
  if (!m) return null;
  const kind = m[1] === "glesson" ? "lesson" : m[1] === "grelesson" ? "relesson" : "check";
  return { kind, ruleId: m[2] as string };
}

export function isGrammarTask(taskId: string): boolean {
  return parseGrammarTask(taskId) !== null;
}

const unitOf = (ruleId: string): string => `${UNIT_PREFIX}${ruleId}`;

function ownExercises(ruleId: string, exercises: Exercise[]): Exercise[] {
  return exercises.filter((e) => e.senseIds.length === 1 && e.senseIds[0] === unitOf(ruleId));
}

/**
 * The three lesson items of a rule, each from a different family: a choice comprehension
 * (initial), a typed recall (initial) and one more choice (practice). `seen` holds the
 * families seen before the plan; a re-lesson prefers those and never takes an unseen
 * family while a seen one of the needed type is left. [] when the lesson cannot be built.
 */
function lessonItems(ruleId: string, exercises: Exercise[], seen: SeenFamily[], again: boolean): TaskExercise[] {
  const own = ownExercises(ruleId, exercises);
  const seenFamilies = new Set(seen.filter((f) => f.senseId === unitOf(ruleId)).map((f) => f.familyId));
  const used = new Set<string>();
  const pick = (fits: (e: Exercise) => boolean): Exercise | undefined => {
    const open = own.filter((e) => fits(e) && !used.has(e.familyId));
    const choice = again ? (open.find((e) => seenFamilies.has(e.familyId)) ?? open[0]) : open[0];
    if (choice) used.add(choice.familyId);
    return choice;
  };
  const first = pick((e) => e.kind === "choice" && e.evidenceType === "comprehension");
  const recall = pick((e) => e.kind === "typed" && e.evidenceType === "recall");
  const more = pick((e) => e.kind === "choice");
  if (!first || !recall || !more) return [];
  return [
    { exercise: first, phase: "initial" },
    { exercise: recall, phase: "initial" },
    { exercise: more, phase: "practice" },
  ];
}

/** The one delayed-check item: a family never seen for the rule, recall first. */
function checkItems(ruleId: string, exercises: Exercise[], seen: SeenFamily[]): TaskExercise[] {
  const seenFamilies = new Set(seen.filter((f) => f.senseId === unitOf(ruleId)).map((f) => f.familyId));
  const fresh = ownExercises(ruleId, exercises).filter((e) => !seenFamilies.has(e.familyId));
  const pick = fresh.find((e) => e.evidenceType === "recall") ?? fresh[0];
  return pick ? [{ exercise: pick, phase: "delayed" }] : [];
}

/**
 * Items of a grammar task from the shown grammar exercises; [] for another task or when the
 * data does not allow it. Pass the families seen before the plan for a lesson, and every
 * family seen for a check.
 */
export function grammarExercisesForTask(taskId: string, exercises: Exercise[], seen: SeenFamily[]): TaskExercise[] {
  const task = parseGrammarTask(taskId);
  if (!task) return [];
  if (task.kind === "check") return checkItems(task.ruleId, exercises, seen);
  return lessonItems(task.ruleId, exercises, seen, task.kind === "relesson");
}

/** One learning day as grammar planning reads it. */
export type GrammarDay = { planId: string; seq: number; taskIds: string[]; attempts: PlanAttempt[] };

/** Read every day's task ids and attempts (any failure rejects; the caller plans without grammar). */
export async function loadGrammarDays(store: LearningStore): Promise<GrammarDay[]> {
  const summaries = [...(await store.listLearningDays())].sort((a, b) => a.seq - b.seq);
  return Promise.all(
    summaries.map(async (s): Promise<GrammarDay> => {
      const [plan, attempts] = await Promise.all([store.getPlanBySeq(s.seq), store.listPlanAttempts(s.id)]);
      return { planId: s.id, seq: s.seq, taskIds: (plan?.tasks ?? []).map((x) => x.taskId), attempts };
    }),
  );
}

/** The task part of a `<planId>:<taskId>|<item>` slot. */
function slotTask(slot: string): string {
  const colon = slot.indexOf(":");
  const bar = slot.indexOf("|");
  return slot.slice(colon + 1, bar === -1 ? undefined : bar);
}

/** Families seen for a rule before one plan: attempts of every other plan. */
export function familiesSeenBefore(days: GrammarDay[], planId: string, ruleId: string): SeenFamily[] {
  const unit = unitOf(ruleId);
  const out = new Map<string, SeenFamily>();
  for (const d of days) {
    if (d.planId === planId) continue;
    for (const a of d.attempts) {
      if (a.senseIds.includes(unit)) out.set(a.familyId, { senseId: unit, familyId: a.familyId });
    }
  }
  return [...out.values()];
}

/** The last two graded answers of a rule (any phase, any day, no game slots) are both wrong. */
function lastTwoWrong(days: GrammarDay[], ruleId: string): boolean {
  const unit = unitOf(ruleId);
  const graded = days
    .flatMap((d) => d.attempts)
    .filter(
      (a) =>
        a.senseIds.includes(unit) &&
        !slotTask(a.taskSlotId).startsWith("game:") &&
        (a.outcome === "correct" || a.outcome === "incorrect"),
    )
    .sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  const last = graded.slice(-2);
  return last.length === 2 && last.every((a) => a.outcome === "incorrect");
}

export type GrammarPlan = { lesson: PlanTask | null; checks: PlanTask[] };

export type GrammarPlanArgs = {
  source: GrammarSource;
  events: EvidenceEvent[];
  /** Every family seen so far. */
  seen: SeenFamily[];
  days: GrammarDay[];
  /** The learning day being planned. */
  seq: number;
  now: Date;
};

/** Plan the grammar candidates of one learning day (see the decisions of S14g-T8). */
export function planGrammar(args: GrammarPlanArgs): GrammarPlan {
  const { source, events, seen, days, seq, now } = args;
  const eventsOf = (ruleId: string): EvidenceEvent[] => events.filter((e) => e.senseId === unitOf(ruleId));
  const taught = (ruleId: string): boolean => eventsOf(ruleId).length > 0;
  const buildable = (taskId: string): boolean => grammarExercisesForTask(taskId, source.exercises, seen).length > 0;
  const none: GrammarPlan = { lesson: null, checks: [] };
  if (source.rules.length === 0 && source.current.length === 0) return none;

  const lastRelesson = (ruleId: string): number =>
    days.reduce((m, d) => (d.taskIds.includes(`grelesson:${ruleId}`) ? Math.max(m, d.seq) : m), -Infinity);

  const lessonTask = (id: string, order: number): PlanTask => ({
    id,
    kind: "grammar_lesson",
    minutes: GRAMMAR_LESSON_MINUTES,
    dueAt: null,
    order,
  });
  let lesson: PlanTask | null = null;
  let relessonRule: string | null = null;
  for (const [index, rule] of source.rules.entries()) {
    if (!taught(rule.id) || seq - lastRelesson(rule.id) < RELESSON_GAP_DAYS) continue;
    const state = evaluateSense(eventsOf(rule.id), now).state;
    // A failure resets the cycle, so a rule in `learning`/`relearning` never gets a check.
    if (!lastTwoWrong(days, rule.id) && state !== "learning" && state !== "relearning") continue;
    const id = `grelesson:${rule.id}`;
    if (!buildable(id)) continue;
    lesson = lessonTask(id, index);
    relessonRule = rule.id;
    break;
  }
  if (!lesson) {
    for (const [index, rule] of source.current.entries()) {
      if (taught(rule.id)) continue;
      const id = `glesson:${rule.id}`;
      if (!buildable(id)) continue;
      lesson = lessonTask(id, index);
      break;
    }
  }

  const due: PlanTask[] = [];
  source.rules.forEach((rule, index) => {
    if (rule.id === relessonRule || !taught(rule.id)) return;
    const evaluation = evaluateSense(eventsOf(rule.id), now);
    if (
      evaluation.state !== "delayed_due" ||
      evaluation.nextCheckEarliest === null ||
      evaluation.nextCheckEarliest.getTime() > now.getTime()
    ) {
      return;
    }
    const id = `gcheck:${rule.id}`;
    if (!buildable(id)) return;
    due.push({
      id,
      kind: "grammar_check",
      minutes: GRAMMAR_CHECK_MINUTES,
      dueAt: evaluation.nextCheckEarliest,
      order: index,
    });
  });
  due.sort((a, b) => (a.dueAt as Date).getTime() - (b.dueAt as Date).getTime() || a.order - b.order);
  return { lesson, checks: due.slice(0, MAX_GRAMMAR_CHECKS) };
}
