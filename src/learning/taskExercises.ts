import type { Exercise } from "../content/exercise";
import type { SeenFamily } from "../data/learningStore";
import {
  genCheck,
  genGlossChoice,
  genRecall,
  genRewrite,
  genSpellPractice,
  genSpellTransfer,
  isGeneratedFamily,
  type GenSense,
} from "./generatedItems";
import type { SkillStatus } from "./wordSkills";
import { parseGameTask, parseRuleToken } from "../games/gameTasks";
import { grammarExercisesForTask, isGrammarTask } from "./grammarTasks";
import { parseSpellingTask } from "./spellingPractice";

export type TaskExercise = { exercise: Exercise; phase: "initial" | "delayed" | "practice" };

/** The separate meaning and spelling status of one word (see `wordSkills.ts`). */
export type WordStatus = { meaning: SkillStatus; spelling: SkillStatus };
export type FocusOf = (senseId: string) => WordStatus | undefined;

/** `focus:<senseId>+<senseId>...` (DEC-37 item 04), or null. */
export function parseFocusTask(taskId: string): { senseIds: string[] } | null {
  const m = /^focus:(.+)$/.exec(taskId);
  if (!m) return null;
  const senseIds = (m[1] as string).split("+").filter((x) => x !== "");
  return senseIds.length === 0 ? null : { senseIds };
}

/**
 * The items one word gets: a meaning choice unless meaning is known; writing (typed,
 * with the usual cues) when spelling needs practice; an independent typed item with the
 * gloss only when spelling is not checked yet; nothing for spelling that is known.
 */
export function focusItemKinds(status: WordStatus): { meaning: boolean; writing: "practice" | "independent" | null } {
  return {
    meaning: status.meaning !== "knows",
    writing:
      status.spelling === "needs_practice" ? "practice" : status.spelling === "not_checked" ? "independent" : null,
  };
}

/**
 * A task is playable when some shown pack still has exercises for it. The one rule for
 * planning (`App.tsx`) and the scripted learner (`src/journey/learner.ts`); packs pass
 * their senses, so a generated delayed check is playable too.
 */
export function packsPlayable(
  packs: { exercises: Exercise[]; senses: (GenSense & { example?: string })[] }[],
  taskId: string,
  seenFamilies: SeenFamily[],
): boolean {
  return packs.some((p) => exercisesForTask(taskId, p.exercises, seenFamilies, p.senses).length > 0);
}

/** Choose the exercises for a plan task; unknown tasks or missing material give []. */
export function exercisesForTask(
  taskId: string,
  exercises: Exercise[],
  seenFamilies: SeenFamily[],
  senses: (GenSense & { example?: string })[] = [],
  focusOf?: FocusOf,
): TaskExercise[] {
  if (isGrammarTask(taskId)) return grammarExercisesForTask(taskId, exercises, seenFamilies);
  const focus = parseFocusTask(taskId);
  if (focus) {
    // Every word must be available. Without known statuses a word gets a meaning choice
    // and an independent typed item (nothing is assumed about what it already knows).
    const items: TaskExercise[] = [];
    const known = senses.filter((s) => focus.senseIds.includes(s.id));
    for (const senseId of focus.senseIds) {
      const sense = senses.find((s) => s.id === senseId);
      if (!sense) return [];
      const own = exercises.filter((e) => e.senseIds.includes(senseId));
      const status = focusOf?.(senseId) ?? { meaning: "needs_practice", spelling: "not_checked" };
      const kinds = focusItemKinds(status);
      if (kinds.meaning) items.push({ exercise: genGlossChoice(sense, [...known, ...senses]), phase: "practice" });
      if (kinds.writing === "practice") items.push({ exercise: genRecall(sense, own), phase: "practice" });
      else if (kinds.writing === "independent") items.push({ exercise: genRewrite(sense, own), phase: "practice" });
    }
    return items;
  }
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
    // An exercise shared by two words (two senses of one lemma) would be asked once per
    // word in one set, so exercises of this word alone go first.
    const forSense = exercises
      .filter((e) => e.senseIds.includes(senseId))
      .sort((a, b) => Number(a.senseIds.length > 1) - Number(b.senseIds.length > 1));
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
    // A family shared by several words (a match) would be asked once per word in one set, so
    // a single-word family goes first and a shared one is the last resort.
    const single = fresh.filter((e) => e.senseIds.length === 1);
    const pick = single.find((e) => e.evidenceType === "recall") ?? single[0];
    if (pick) return [{ exercise: pick, phase: "delayed" }];
    // Two delayed checks need two families the lesson did not use; a word with only three
    // would never verify. Without a batch family left, the check is a generated item whose
    // family only checks use (variant 1 for the first such check, the next unused one after that).
    const sense = senses.find((s) => s.id === senseId);
    if (sense) {
      const own = exercises.filter((e) => e.senseIds.includes(senseId));
      const used = new Set(seenFamilies.filter((f) => f.senseId === senseId).map((f) => f.familyId));
      for (let variant = 1; ; variant++) {
        const exercise = genCheck(sense, variant, own);
        if (!used.has(exercise.familyId)) return [{ exercise, phase: "delayed" }];
      }
    }
    const shared = fresh.find((e) => e.evidenceType === "recall") ?? fresh[0];
    return shared ? [{ exercise: shared, phase: "delayed" }] : [];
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
  // A game order item from a rule example (`rx.<ruleId>.<n>`) shows a rule, not a word.
  if (game) return game.senseIds.map((id) => {
    const rule = parseRuleToken(id);
    return rule ? `rule:${rule.ruleId}` : id;
  });
  if (isGrammarTask(taskId)) return [];
  // Focus items show a gloss or the options of a gloss question, never a lesson.
  if (parseFocusTask(taskId)) return [];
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

const SET_PREFIXES = ["learn:", "check:", "recall:", "spell:", "transfer:", "focus:"];

/** Plan tasks that are played inside the practice sets (learn, check, recall, spelling). */
export function isSetTask(taskId: string): boolean {
  return SET_PREFIXES.some((p) => taskId.startsWith(p));
}
