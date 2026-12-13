import type { Exercise } from "../content/exercise";
import type { EvidenceEvent } from "../core/mastery";

export type TaskExercise = { exercise: Exercise; phase: "initial" | "delayed" };

/** Choose the exercises for a plan task; unknown tasks or missing material give []. */
export function exercisesForTask(
  taskId: string,
  exercises: Exercise[],
  events: EvidenceEvent[],
): TaskExercise[] {
  if (taskId.startsWith("learn:")) {
    const senseId = taskId.slice("learn:".length);
    const forSense = exercises.filter((e) => e.senseIds.includes(senseId));
    const comprehension = forSense.find((e) => e.evidenceType === "comprehension");
    if (!comprehension) return [];
    const recall = forSense.find(
      (e) => e.evidenceType === "recall" && e.familyId !== comprehension.familyId,
    );
    if (!recall) return [];
    return [
      { exercise: comprehension, phase: "initial" },
      { exercise: recall, phase: "initial" },
    ];
  }
  if (taskId.startsWith("check:")) {
    const senseId = taskId.slice("check:".length);
    // A check uses only families the learner has never seen (a hinted answer exposes one too).
    const seen = new Set(events.filter((e) => e.senseId === senseId).map((e) => e.itemFamilyId));
    const fresh = exercises.filter((e) => e.senseIds.includes(senseId) && !seen.has(e.familyId));
    const pick = fresh.find((e) => e.evidenceType === "recall") ?? fresh[0];
    return pick ? [{ exercise: pick, phase: "delayed" }] : [];
  }
  return [];
}
