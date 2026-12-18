import { buildDailyPlan, type PlanTask } from "../core/planner";
import { evaluateSense } from "../core/mastery";
import { loadSpellingInput, parseSpellingTask, planSpelling, type LemmaOf } from "./spellingPractice";
import { GAME_MINUTES, planGameTaskId, type GameMechanic, type GameSkill } from "../games/gameTasks";
import { attemptSeed } from "../games/shuffle";
import type { ClozeSense } from "./generatedItems";
import type { EvidenceEvent } from "../core/mastery";
import { isServicePeriod, localDay } from "../core/time";
import {
  StoreError,
  type LearningStore,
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
];

/** Sense data by id over every pack the app can show (see `contentSenses`). */
export type SenseOf = (id: string) => ClozeSense | undefined;

/** Senses with evidence before this plan, the most recently studied first. */
function studiedSenseIds(events: EvidenceEvent[]): string[] {
  const latest = new Map<string, number>();
  for (const e of events) latest.set(e.senseId, Math.max(latest.get(e.senseId) ?? 0, e.submittedAt.getTime()));
  return [...latest.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
}

const MECHANICS: Record<GameSkill, [GameMechanic, GameMechanic]> = {
  // Odd learning days: memory and order; even days: tiles and sort.
  vocabulary: ["memory", "tiles"],
  grammar: ["order", "sort"],
};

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
      for (const ids of [studied, [...studied, ...learnSenseIds]]) {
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
    } else if (evaluation.state === "unseen") {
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

  let gameFor: ReturnType<typeof makeGameFor> | undefined;
  if (senseOf) {
    const spellingSenses = new Set<string>();
    for (const t of tasks) {
      const sp = parseSpellingTask(t.id);
      if (sp) for (const id of sp.senseIds) spellingSenses.add(id);
    }
    gameFor = makeGameFor(senseOf, studiedSenseIds(events), spellingSenses, day);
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
): Promise<StoredPlan> {
  const tasks = await buildNextTasks(store, senseIds, playable, carried, shows, lemmaOf, senseOf, afterSeq + 1);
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
): Promise<StoredPlan> {
  const now = await store.serverNow();
  const current = await store.getCurrentPlan();
  if (!current) return startAfter(store, 0, senseIds, playable, [], shows, lemmaOf, senseOf);
  if (current.localDay === localDay(now)) return current;
  // A day whose study tasks are done but whose assessment is open stays current across
  // midnight: the assessment (session `day:<planId>`) must be finished first.
  if (hasOpenAssessment(current)) return current;
  return startAfter(store, current.seq, senseIds, playable, current.tasks, shows, lemmaOf, senseOf);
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
): Promise<StoredPlan> {
  const current = await store.getCurrentPlan();
  if (!current) return startAfter(store, 0, senseIds, playable, [], shows, lemmaOf, senseOf);
  if (!isFinished(current)) throw new StoreError("out_of_order", "current learning day is unfinished");
  return startAfter(store, current.seq, senseIds, playable, [], shows, lemmaOf, senseOf);
}
