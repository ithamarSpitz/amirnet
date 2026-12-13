import { buildDailyPlan, type PlanTask } from "../core/planner";
import { evaluateSense, type EvidenceEvent } from "../core/mastery";
import { isServicePeriod, localDay } from "../core/time";
import type { LearningStore, StoredPlan } from "../data/learningStore";

const CHECK_MINUTES = 3;
const LEARN_MINUTES = 6;
const SERVICE_REQUEST_MINUTES = 60;
const POST_SERVICE_REQUEST_MINUTES = 360;
const HOUR_MS = 3_600_000;

/** The local day before `day`, found by stepping back until the date changes. */
function previousDay(now: Date, day: string): string {
  for (let h = 1; h <= 30; h++) {
    const d = localDay(new Date(now.getTime() - h * HOUR_MS));
    if (d !== day) return d;
  }
  throw new Error("could not find the previous local day");
}

/**
 * Return today's saved plan, building and saving it first when it does not exist.
 * `playable` says whether a task can be played with the content shown now; a task that
 * cannot (a check with no unseen exercise left) is neither planned nor carried forward,
 * so it never blocks later work.
 */
export async function planToday(
  store: LearningStore,
  senseIds: string[],
  playable: (taskId: string, events: EvidenceEvent[]) => boolean = () => true,
): Promise<StoredPlan> {
  const now = await store.serverNow();
  const day = localDay(now);
  const existing = await store.getPlan(day);
  if (existing) return existing;

  const yesterday = await store.getPlan(previousDay(now, day));
  const tasks: PlanTask[] = [];
  const taken = new Set<string>();
  const events = await store.listEvidenceEvents();
  if (yesterday) {
    const pending = yesterday.tasks.filter(
      (t) => t.status === "pending" && playable(t.taskId, events),
    );
    pending.forEach((t) => {
      tasks.push({
        id: t.taskId,
        kind: "prior_learner_action",
        minutes: t.minutes,
        dueAt: null,
        order: t.position,
      });
      taken.add(t.taskId);
    });
  }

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
      if (taken.has(id) || !playable(id, events)) return;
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

  const plan = buildDailyPlan({
    localDay: day,
    isSimulationDay: false,
    requestedMinutes: isServicePeriod(day) ? SERVICE_REQUEST_MINUTES : POST_SERVICE_REQUEST_MINUTES,
    tasks,
  });
  await store.savePlan(plan.tasks.map((t) => ({ id: t.id, kind: t.kind, minutes: t.minutes })));
  const saved = await store.getPlan(day);
  if (!saved) throw new Error("saved plan could not be read back");
  return saved;
}
