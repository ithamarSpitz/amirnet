import { isServicePeriod } from "./time";

export type TaskKind =
  | "prior_learner_action"
  | "due_review"
  | "matured_assigned_check"
  | "assigned_replacement"
  | "unassigned_new_skill"
  | "unassigned_new_sense"
  | "server_only_pending"
  | "simulation_obligation"
  | "optional_existing_practice"
  | "same_day_recall"
  | "day_assessment"
  | "spelling_practice"
  | "spelling_transfer"
  | "game"
  | "skill_practice"
  | "grammar_lesson"
  | "grammar_check";

export type PlanTask = {
  id: string;
  kind: TaskKind;
  minutes: number;
  dueAt: Date | null;
  order: number;
};

export type DeferralReason = "prior_work_first" | "not_simulation_day" | "backlog" | "over_budget";

/** The day's grammar candidates (DEC-36): at most one lesson and at most two checks, due first. */
export type GrammarPlanInput = { lesson: PlanTask | null; checks: PlanTask[] };

export type DailyPlanInput = {
  localDay: string;
  isSimulationDay: boolean;
  requestedMinutes: number;
  tasks: PlanTask[];
  /** Sense ids whose word a task shows (lemma in a prompt, passage, option or match pair). */
  shows?: (taskId: string) => string[];
  /** Id of a spelling practice task that is due (the 3-learning-day guarantee), if any. */
  dueSpelling?: string;
  /** Learning day number; with `gameFor` it drives the game alternation. */
  seq?: number;
  /** The day's word-skill practice task (DEC-37 item 04), or null/absent for none. */
  skillPractice?: PlanTask | null;
  /**
   * A game task of one skill, or null when the data does not allow it. `learnSenseIds`
   * are the senses of the learn tasks that are still in the plan; a game may use one only
   * from that list.
   */
  gameFor?: (skill: "vocabulary" | "grammar", learnSenseIds: string[], seq: number) => PlanTask | null;
  /** Grammar lesson and checks; without it no grammar is planned. */
  grammar?: GrammarPlanInput;
};

export type DailyPlan = {
  tasks: PlanTask[];
  deferred: { id: string; reason: DeferralReason }[];
  waiting: PlanTask[];
  budgetMinutes: number;
  remainingMinutes: number;
  reason: "prior_work" | "obligations" | "new_material" | "empty";
};

const RECALL_MINUTES = 2;
const ASSESSMENT_MINUTES = 4;
export const ASSESSMENT_ID = "assess";
const MIN_GAP = 2;
const MAX_GRAMMAR_CHECKS = 2;

type GameSkill = "vocabulary" | "grammar";

function skillOfGame(id: string): GameSkill {
  return /^game:(memory|tiles):/.test(id) ? "vocabulary" : "grammar";
}

function gameSenseIds(id: string): string[] {
  return id.split(":").slice(2).join(":").split("+").filter((x) => x !== "");
}

/**
 * Put games into a plan list that already holds the recalls. A game using a sense learned
 * today goes after every same-day recall; any other game goes right after the learn and
 * check tasks.
 */
function withGames(list: PlanTask[], games: PlanTask[], learnSenseIds: string[]): PlanTask[] {
  const out = [...list];
  for (const g of games) {
    const usesToday = gameSenseIds(g.id).some((id) => learnSenseIds.includes(id));
    // Grammar tasks come before every game.
    let lastGrammar = -1;
    out.forEach((t, i) => {
      if (isGrammarKind(t.kind)) lastGrammar = i;
    });
    let at = out.length;
    if (usesToday) {
      let last = -1;
      out.forEach((t, i) => {
        if (t.kind === "same_day_recall") last = i;
      });
      if (last >= 0) at = Math.max(last, lastGrammar) + 1;
    } else {
      let last = -1;
      out.forEach((t, i) => {
        if (/^(learn|check):/.test(t.id) || t.kind === "game" || isGrammarKind(t.kind)) last = i;
      });
      at = last >= 0 ? last + 1 : out.length;
    }
    out.splice(at, 0, g);
  }
  return out;
}

function isGrammarKind(kind: TaskKind): boolean {
  return kind === "grammar_lesson" || kind === "grammar_check";
}

function involvesSense(id: string, senseId: string): boolean {
  return id.endsWith(`:${senseId}`);
}

/**
 * Add one same-day recall after each learn task: after at least two other tasks that do
 * not involve its sense (or after all other tasks when the plan is short), and after any
 * task that shows the word plus one more unrelated task.
 */
function withSameDayRecalls(base: PlanTask[], shows: (id: string) => string[]): PlanTask[] {
  const list = [...base];
  const place = (learn: PlanTask, countRecalls: boolean): boolean => {
    const senseId = learn.id.slice("learn:".length);
    const start = list.findIndex((t) => t.id === learn.id);
    const unrelated = (t: PlanTask): boolean =>
      !involvesSense(t.id, senseId) && (countRecalls || t.kind !== "same_day_recall");
    // Index just after `count` unrelated tasks, scanning from `from`; -1 when short.
    const after = (from: number, count: number): number => {
      let seen = 0;
      for (let i = from; i < list.length; i++) {
        if (unrelated(list[i] as PlanTask)) seen++;
        if (seen === count) return i + 1;
      }
      return -1;
    };
    let pos = after(start + 1, MIN_GAP);
    while (pos >= 0) {
      let lastExposure = -1;
      for (let i = start + 1; i < pos; i++) {
        if (shows((list[i] as PlanTask).id).includes(senseId)) lastExposure = i;
      }
      if (lastExposure < 0) break;
      const next = after(lastExposure + 1, 1);
      if (next < 0) {
        pos = -1;
        break;
      }
      if (next <= pos) break;
      pos = next;
    }
    if (pos < 0) {
      if (!countRecalls) return false;
      pos = list.length;
    }
    list.splice(pos, 0, {
      id: `recall:${senseId}`,
      kind: "same_day_recall",
      minutes: RECALL_MINUTES,
      dueAt: null,
      order: learn.order,
    });
    return true;
  };
  // First the learns with enough other plan tasks after them; the rest go as late as
  // possible, after the recalls already placed (which also count as unrelated work).
  const learns = base.filter((t) => t.id.startsWith("learn:"));
  const deferred = learns.filter((l) => !place(l, false));
  for (const l of deferred) place(l, true);
  return list;
}

const SERVICE_CAP_MINUTES = 60;
const POST_SERVICE_CAP_MINUTES = 360;

function byOrderThenId(a: PlanTask, b: PlanTask): number {
  if (a.order !== b.order) return a.order - b.order;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function byDueThenId(a: PlanTask, b: PlanTask): number {
  if (a.dueAt === null && b.dueAt !== null) return 1;
  if (a.dueAt !== null && b.dueAt === null) return -1;
  if (a.dueAt !== null && b.dueAt !== null) {
    const diff = a.dueAt.getTime() - b.dueAt.getTime();
    if (diff !== 0) return diff;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function buildDailyPlan(input: DailyPlanInput): DailyPlan {
  const service = isServicePeriod(input.localDay);
  const cap = service ? SERVICE_CAP_MINUTES : POST_SERVICE_CAP_MINUTES;
  const budgetMinutes = Math.min(input.requestedMinutes, cap);
  const ofKind = (...kinds: TaskKind[]): PlanTask[] =>
    input.tasks.filter((t) => kinds.includes(t.kind));

  const planned: PlanTask[] = [];
  const deferred: DailyPlan["deferred"] = [];
  let used = 0;

  // (a) prior learner work, always kept.
  const prior = ofKind("prior_learner_action").sort(byOrderThenId);
  for (const t of prior) {
    planned.push(t);
    used += t.minutes;
  }

  const fits = (t: PlanTask): boolean => used + t.minutes <= budgetMinutes;
  const sims = ofKind("simulation_obligation").sort(byOrderThenId);
  let simPlanned = false;

  // (b) simulations during the service period: outside the cap.
  if (service) {
    for (const t of sims) {
      if (prior.length > 0) deferred.push({ id: t.id, reason: "prior_work_first" });
      else if (!input.isSimulationDay) deferred.push({ id: t.id, reason: "not_simulation_day" });
      else {
        planned.push(t);
        simPlanned = true;
      }
    }
  }

  // (c) obligations; after the service period simulations come first and count.
  const obligations = ofKind("due_review", "matured_assigned_check", "assigned_replacement").sort(
    byDueThenId,
  );
  const candidates: PlanTask[] = [];
  if (!service) {
    for (const t of sims) {
      if (prior.length > 0) deferred.push({ id: t.id, reason: "prior_work_first" });
      else if (!input.isSimulationDay) deferred.push({ id: t.id, reason: "not_simulation_day" });
      else candidates.push(t);
    }
  }
  candidates.push(...obligations);
  let allFitted = true;
  for (const t of candidates) {
    if (fits(t)) {
      planned.push(t);
      used += t.minutes;
      if (t.kind === "simulation_obligation") simPlanned = true;
    } else {
      deferred.push({ id: t.id, reason: "over_budget" });
      allFitted = false;
    }
  }
  // Step (c) is non-empty when it holds any obligation, even if none fitted.
  const stepCNonEmpty = candidates.length > 0 || simPlanned;

  // (d) new material only with no backlog.
  const units = [
    ...ofKind("unassigned_new_skill").sort(byOrderThenId),
    ...ofKind("unassigned_new_sense").sort(byOrderThenId),
  ];
  let newAdded = 0;
  if (prior.length > 0 || !allFitted) {
    for (const t of units) deferred.push({ id: t.id, reason: "backlog" });
  } else {
    for (const t of units) {
      if (fits(t)) {
        planned.push(t);
        used += t.minutes;
        newAdded++;
      } else deferred.push({ id: t.id, reason: "over_budget" });
    }
  }

  // (e) server-only work waits; (f) optional practice is never planned.
  const waiting = ofKind("server_only_pending").sort(byOrderThenId);

  // (g) spelling tasks (DEC-35 item 05), after the recalls and before the assessment.
  const shows = input.shows ?? (() => []);
  const sumMinutes = (list: PlanTask[]): number => {
    let total = 0;
    for (const t of list) {
      if (t.kind === "day_assessment") continue;
      if (service && t.kind === "simulation_obligation") continue;
      total += t.minutes;
    }
    return total;
  };
  // Games (DEC-35 item 01): chosen after the learn tasks are known, and again after a trim.
  let secondGame = false;
  const learnSenseIds = (): string[] =>
    planned.filter((t) => t.id.startsWith("learn:")).map((t) => t.id.slice("learn:".length));
  const gameOrder: GameSkill[] = (input.seq ?? 0) % 2 === 1 ? ["grammar", "vocabulary"] : ["vocabulary", "grammar"];
  const chooseGames = (): PlanTask[] => {
    if (!input.gameFor || input.seq === undefined) return [];
    const learn = learnSenseIds();
    let first: PlanTask | null = null;
    for (const skill of gameOrder) {
      first = input.gameFor(skill, learn, input.seq);
      if (first) break;
    }
    if (!first) return [];
    if (!secondGame) return [first];
    const other = gameOrder.find((k) => k !== skillOfGame((first as PlanTask).id)) as GameSkill;
    const second = input.gameFor(other, learn, input.seq);
    return second ? [first, second] : [first];
  };
  // Grammar (DEC-36): checks first, then the lesson; they follow the learn and check tasks.
  const grammarPlanned: PlanTask[] = [];
  const grammarOrdered = (): PlanTask[] => [
    ...grammarPlanned.filter((t) => t.kind === "grammar_check"),
    ...grammarPlanned.filter((t) => t.kind === "grammar_lesson"),
  ];
  const assemble = (): PlanTask[] => {
    const games = chooseGames();
    return withGames(withSameDayRecalls([...planned, ...grammarOrdered()], shows), games, learnSenseIds());
  };
  // Make room by dropping the newest new material; false when there is none left.
  const trimNew = (): boolean => {
    let at = -1;
    for (const kind of ["unassigned_new_sense", "unassigned_new_skill"] as const) {
      for (let i = planned.length - 1; i >= 0 && at < 0; i--) {
        if ((planned[i] as PlanTask).kind === kind) at = i;
      }
      if (at >= 0) break;
    }
    if (at < 0) return false;
    const [removed] = planned.splice(at, 1);
    deferred.push({ id: (removed as PlanTask).id, reason: "over_budget" });
    newAdded--;
    return true;
  };
  // One grammar task is guaranteed when any is available: the earliest-due check, else the
  // lesson. It is planned on backlog days too; the others only fit what is left.
  const grammarChecks = [...(input.grammar?.checks ?? [])].slice(0, MAX_GRAMMAR_CHECKS);
  const grammarLesson = input.grammar?.lesson ?? null;
  const guaranteedGrammar = grammarChecks[0] ?? grammarLesson;
  if (guaranteedGrammar) grammarPlanned.push(guaranteedGrammar);
  let withRecalls = assemble();
  const hadGame = withRecalls.some((t) => t.kind === "game");
  // The guaranteed game and grammar task go in even when tight: new material makes room,
  // then they stay anyway.
  while (
    (hadGame || guaranteedGrammar !== null) &&
    sumMinutes(withRecalls) > budgetMinutes &&
    trimNew()
  ) {
    withRecalls = assemble();
  }
  const spellPractice = ofKind("spelling_practice").sort(byOrderThenId);
  const spellTransfer = ofKind("spelling_transfer").sort(byOrderThenId);
  const quiet = prior.length === 0 && allFitted;
  const addedPractice: PlanTask[] = [];
  const addedTransfer: PlanTask[] = [];
  const placePractice = (t: PlanTask): void => {
    const due = input.dueSpelling === t.id;
    if (!due && !quiet) {
      deferred.push({ id: t.id, reason: "backlog" });
      return;
    }
    if (due) {
      // A due practice always goes in: new material makes room, newest first.
      while (sumMinutes(withRecalls) + sumMinutes(addedPractice) + t.minutes > budgetMinutes && trimNew()) {
        withRecalls = assemble();
      }
      addedPractice.push(t);
    } else if (sumMinutes(withRecalls) + sumMinutes(addedPractice) + t.minutes <= budgetMinutes) {
      addedPractice.push(t);
    } else deferred.push({ id: t.id, reason: "over_budget" });
  };
  for (const t of spellPractice.filter((x) => input.dueSpelling === x.id)) placePractice(t);
  // The other grammar tasks (the remaining checks, then the lesson) fit what is left, and
  // only on a day without backlog.
  const otherGrammar = [...grammarChecks, ...(grammarLesson ? [grammarLesson] : [])].filter(
    (t) => t !== guaranteedGrammar,
  );
  for (const t of otherGrammar) {
    if (!quiet) deferred.push({ id: t.id, reason: "backlog" });
    else if (sumMinutes(withRecalls) + sumMinutes(addedPractice) + t.minutes <= budgetMinutes) {
      grammarPlanned.push(t);
      withRecalls = assemble();
    } else deferred.push({ id: t.id, reason: "over_budget" });
  }
  for (const t of spellPractice.filter((x) => input.dueSpelling !== x.id)) placePractice(t);
  for (const t of spellTransfer) {
    if (!quiet) deferred.push({ id: t.id, reason: "backlog" });
    else if (sumMinutes(withRecalls) + sumMinutes(addedPractice) + sumMinutes(addedTransfer) + t.minutes <= budgetMinutes) {
      addedTransfer.push(t);
    } else deferred.push({ id: t.id, reason: "over_budget" });
  }
  // Word-skill practice: like a transfer, only on a quiet day and only when it fits.
  const addedSkill: PlanTask[] = [];
  if (input.skillPractice) {
    const t = input.skillPractice;
    if (!quiet) deferred.push({ id: t.id, reason: "backlog" });
    else if (
      sumMinutes(withRecalls) + sumMinutes(addedPractice) + sumMinutes(addedTransfer) + t.minutes <=
      budgetMinutes
    ) {
      addedSkill.push(t);
    } else deferred.push({ id: t.id, reason: "over_budget" });
  }
  // The second game only fits in what is left, and never when work is carried over.
  if (hadGame && prior.length === 0) {
    secondGame = true;
    const both = assemble();
    const extra =
      sumMinutes(both) + sumMinutes(addedPractice) + sumMinutes(addedTransfer) + sumMinutes(addedSkill);
    if (both.filter((t) => t.kind === "game").length === 2 && extra <= budgetMinutes) withRecalls = both;
  }
  withRecalls.push(...addedTransfer, ...addedPractice, ...addedSkill);
  if (
    addedTransfer.length + addedPractice.length + addedSkill.length > 0 ||
    withRecalls.some((t) => t.kind === "game" || isGrammarKind(t.kind))
  ) newAdded += 1;
  // Every learning day with learn, recall or check work ends with one assessment, always last.
  const hasStudy = withRecalls.some((t) => /^(learn|recall|check):/.test(t.id));
  const hasAssessment = withRecalls.some((t) => t.kind === "day_assessment");
  if (hasStudy && !hasAssessment) {
    withRecalls.push({
      id: ASSESSMENT_ID,
      kind: "day_assessment",
      minutes: ASSESSMENT_MINUTES,
      dueAt: null,
      order: Number.MAX_SAFE_INTEGER,
    });
  }

  let counted = 0;
  for (const t of withRecalls) {
    if (t.kind === "day_assessment") continue;
    if (service && t.kind === "simulation_obligation") continue;
    counted += t.minutes;
  }

  const reason: DailyPlan["reason"] =
    prior.length > 0
      ? "prior_work"
      : stepCNonEmpty
        ? "obligations"
        : newAdded > 0
          ? "new_material"
          : "empty";

  return {
    tasks: withRecalls,
    deferred,
    waiting,
    budgetMinutes,
    remainingMinutes: Math.max(0, budgetMinutes - counted),
    reason,
  };
}
