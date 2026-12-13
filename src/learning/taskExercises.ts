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
    const own = events.filter((e) => e.senseId === senseId);
    const seen = new Set(own.map((e) => e.itemFamilyId));
    // A family whose only answers mastery ignored (aided) can serve a later check: prefer
    // families never seen, then those never answered unaided.
    const counted = new Set(own.filter((e) => !e.aided).map((e) => e.itemFamilyId));
    const forSense = exercises.filter((e) => e.senseIds.includes(senseId));
    for (const pool of [
      forSense.filter((e) => !seen.has(e.familyId)),
      forSense.filter((e) => !counted.has(e.familyId)),
    ]) {
      const pick = pool.find((e) => e.evidenceType === "recall") ?? pool[0];
      if (pick) return [{ exercise: pick, phase: "delayed" }];
    }
    return [];
  }
  return [];
}
