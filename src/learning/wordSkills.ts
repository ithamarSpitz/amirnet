import type { Exercise } from "../content/exercise";
import type { PlanAttempt } from "../data/learningStore";

export type WordSkill = "meaning" | "spelling";
export type SkillStatus = "knows" | "needs_practice" | "not_checked";
export type FocusNext =
  | "periodic_reviews"
  | "writing"
  | "meaning"
  | "meaning_and_writing"
  | "independent_spelling_check"
  | "meaning_check"
  | "meaning_check_and_writing"
  | "meaning_and_independent_spelling_check"
  | "meaning_check_and_independent_spelling_check";

export type SkillAnswer = Pick<
  PlanAttempt,
  "opportunityId" | "phase" | "outcome" | "confidence" | "aided" | "submittedAt"
> & {
  /** null means the stored item cannot be resolved and is not skill evidence. */
  itemKind: Exercise["kind"] | null;
  itemValid: boolean;
};

export type WordSkillRow = {
  senseId: string;
  meaning: SkillStatus;
  spelling: SkillStatus;
  focus: FocusNext;
};

export type SkillCounts = Record<SkillStatus, number>;
export type SkillTotals = { meaning: SkillCounts; spelling: SkillCounts };

/** The report skill measured by an exercise kind. */
export function skillForKind(kind: Exercise["kind"] | null): WordSkill | null {
  if (kind === "choice" || kind === "match") return "meaning";
  if (kind === "typed") return "spelling";
  return null;
}

/** Resolve runtime-generated exercises without treating an arbitrary `gen:` id as valid. */
export function generatedItemKind(itemId: string): Exercise["kind"] | null {
  if (/^gen:(recall|cloze|check:\d+|spell-practice|spell-transfer):/.test(itemId)) return "typed";
  if (itemId.startsWith("gen:gloss:")) return "choice";
  if (itemId.startsWith("gen:match:")) return "match";
  return null;
}

/**
 * Kind of an answered item when a practice set is restored from the store: the exercise
 * kind if the pack knows the id, else the kind implied by a generated id. Every generated
 * id that is typed live must be typed here too (otherwise a reloaded set counts it as choice).
 */
export function resumedItemKind(itemId: string, known: Map<string, Exercise["kind"]>): Exercise["kind"] {
  const k = known.get(itemId);
  if (k) return k;
  return /^gen:(recall|cloze|rewrite|spell|check:\d+)/.test(itemId) ? "typed" : "choice";
}

/**
 * Status of one word and one skill. Callers pass only answers whose resolved item kind
 * measures that skill. Aided, invalid, undecided and future answers are inert.
 */
export function skillStatus(answers: SkillAnswer[], now: Date): SkillStatus {
  const usable = answers
    .filter(
      (a) =>
        a.itemKind !== null &&
        a.itemValid &&
        !a.aided &&
        (a.outcome === "correct" || a.outcome === "incorrect") &&
        a.submittedAt.getTime() <= now.getTime(),
    )
    .sort(
      (a, b) =>
        a.submittedAt.getTime() - b.submittedAt.getTime() ||
        (a.opportunityId < b.opportunityId ? -1 : a.opportunityId > b.opportunityId ? 1 : 0),
    );

  if (usable.length === 0) return "not_checked";

  let hasIndependentEvidence = false;
  for (const answer of usable) {
    const failed = answer.outcome === "incorrect" || answer.confidence === "guessed";
    if (failed) {
      hasIndependentEvidence = false;
    } else if (answer.phase === "initial" || answer.phase === "delayed") {
      hasIndependentEvidence = true;
    }
  }
  return hasIndependentEvidence ? "knows" : "needs_practice";
}

export function focusNext(meaning: SkillStatus, spelling: SkillStatus): FocusNext {
  if (meaning === "not_checked") {
    if (spelling === "not_checked") return "meaning_check_and_independent_spelling_check";
    if (spelling === "needs_practice") return "meaning_check_and_writing";
    return "meaning_check";
  }
  if (meaning === "knows") {
    if (spelling === "knows") return "periodic_reviews";
    if (spelling === "needs_practice") return "writing";
    return "independent_spelling_check";
  }
  if (spelling === "knows") return "meaning";
  if (spelling === "needs_practice") return "meaning_and_writing";
  return "meaning_and_independent_spelling_check";
}

const emptyCounts = (): SkillCounts => ({ knows: 0, needs_practice: 0, not_checked: 0 });

/** Each row is one word, so repeated answers can never inflate these totals. */
export function skillTotals(rows: WordSkillRow[]): SkillTotals {
  const totals = { meaning: emptyCounts(), spelling: emptyCounts() };
  for (const row of rows) {
    totals.meaning[row.meaning]++;
    totals.spelling[row.spelling]++;
  }
  return totals;
}
