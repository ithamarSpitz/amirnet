import type { Exercise } from "../content/exercise";
import type { SeenFamily } from "../data/learningStore";
import { genRecall, genSpellPractice, genSpellTransfer, isGeneratedFamily, type GenSense } from "./generatedItems";
import { parseGameTask } from "../games/gameTasks";
import { parseSpellingTask } from "./spellingPractice";

export type TaskExercise = { exercise: Exercise; phase: "initial" | "delayed" | "practice" };

/** Choose the exercises for a plan task; unknown tasks or missing material give []. */
export function exercisesForTask(
  taskId: string,
  exercises: Exercise[],
  seenFamilies: SeenFamily[],
  senses: GenSense[] = [],
): TaskExercise[] {
  const spelling = parseSpellingTask(taskId);
  if (spelling) {
    // Every word must be available; a task with a missing sense cannot be played.
    const items: TaskExercise[] = [];
    for (const senseId of spelling.senseIds) {
      const sense = senses.find((s) => s.id === senseId);
      if (!sense) return [];
      const own = exercises.filter((e) => e.senseIds.includes(senseId));
      const exercise =
        spelling.kind === "practice"
          ? genSpellPractice(sense, spelling.category, own)
          : genSpellTransfer(sense, spelling.category, own);
      items.push({ exercise, phase: "practice" });
    }
    return items;
  }
  if (taskId.startsWith("recall:")) {
    // The later same-day recall: the only independent initial recall of the word.
    const senseId = taskId.slice("recall:".length);
    const sense = senses.find((s) => s.id === senseId);
    if (!sense) return [];
    const own = exercises.filter((e) => e.senseIds.includes(senseId));
    return [{ exercise: genRecall(sense, own), phase: "initial" }];
  }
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
      // The typed answer comes right after the word was shown: practice, not evidence.
      { exercise: recall, phase: "practice" },
    ];
  }
  if (taskId.startsWith("check:")) {
    const senseId = taskId.slice("check:".length);
    // A check uses only families the learner has never seen, in any phase (a practice
    // answer or a hinted answer exposes one too).
    const seen = new Set(
      seenFamilies
        .filter((f) => f.senseId === senseId && !isGeneratedFamily(f.familyId)).map((f) => f.familyId),
    );
    const fresh = exercises.filter((e) => e.senseIds.includes(senseId) && !seen.has(e.familyId));
    const pick = fresh.find((e) => e.evidenceType === "recall") ?? fresh[0];
    return pick ? [{ exercise: pick, phase: "delayed" }] : [];
  }
  return [];
}

/**
 * Sense ids whose word a task shows: the lemma appears in a prompt, passage, option or
 * match pair of its exercises (a learn task also shows its own word). Generated recalls
 * show only a gloss and a first letter, so they show nothing.
 */
export function sensesShownBy(taskId: string, exercises: Exercise[], senses: GenSense[]): string[] {
  const spelling = parseSpellingTask(taskId);
  if (spelling) {
    // The rule card and the feedback show the practice words; transfer shows nothing.
    if (spelling.kind === "transfer") return [];
    return spelling.senseIds.filter((id) => senses.some((s) => s.id === id));
  }
  const game = parseGameTask(taskId);
  if (game) return game.senseIds;
  const colon = taskId.indexOf(":");
  const kind = taskId.slice(0, colon);
  const own = taskId.slice(colon + 1);
  if (kind !== "learn" && kind !== "check") return [];
  const list =
    kind === "learn"
      ? exercisesForTask(taskId, exercises, [], senses).map((x) => x.exercise)
      : exercises.filter((e) => e.senseIds.includes(own));
  const text = list
    .flatMap((e) => {
      if (e.kind === "match") return e.pairs.map((p) => p.english);
      if (e.kind === "choice") return [e.prompt, e.passage ?? "", ...e.options];
      return [e.prompt];
    })
    .join("\n")
    .toLowerCase();
  const shown = senses
    .filter((s) => new RegExp(`(^|[^a-z])${s.lemma.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z])`).test(text))
    .map((s) => s.id);
  if (kind === "learn" && !shown.includes(own)) shown.push(own);
  return shown;
}

const SET_PREFIXES = ["learn:", "check:", "recall:", "spell:", "transfer:"];

/** Plan tasks that are played inside the practice sets (learn, check, recall, spelling). */
export function isSetTask(taskId: string): boolean {
  return SET_PREFIXES.some((p) => taskId.startsWith(p));
}
