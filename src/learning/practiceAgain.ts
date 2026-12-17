// "Practise this day again" (DEC-35 item 09): a round on the day's words with new questions
// where possible, weak words first. A round is recorded as practice under the slot
// `<planId>:practice<round>|<itemId>` and never touches the day's tasks, assessment or
// `assessed_at`.

import type { Exercise } from "../content/exercise";
import type { PlanAttempt, SeenFamily } from "../data/learningStore";
import type { DailyReport } from "./dailyReport";
import { parseSlot } from "./dailyReport";
import {
  blankSentence,
  genCloze,
  genGlossChoice,
  isGeneratedFamily,
  type ClozeSense,
} from "./generatedItems";
import { exerciseTexts, wasShown } from "./shownSentences";

export const PRACTICE_CAP = 12;

/** Practice rounds are assessment sessions with this id prefix. */
export const PRACTICE_PREFIX = "practice:";

export function practiceAssessmentId(planId: string, round: number): string {
  return `${PRACTICE_PREFIX}${planId}:${round}`;
}

export function practiceSlotTask(planId: string, round: number): string {
  return `${planId}:practice${round}`;
}

/** The highest practice round with a recorded attempt (0 when none). */
export function highestRound(planId: string, attempts: PlanAttempt[]): number {
  let max = 0;
  for (const a of attempts) {
    const s = parseSlot(planId, a.taskSlotId);
    if (s?.kind === "practice" && s.round > max) max = s.round;
  }
  return max;
}

export type PracticeInput = {
  report: DailyReport;
  /** Every sense the app can show, with its example sentence. */
  senses: ClozeSense[];
  exercises: Exercise[];
  seen: SeenFamily[];
  /** Ids of every exercise answered in this learning day (tasks, assessment, earlier rounds). */
  usedItemIds: string[];
  /** Sentences already shown during the day. */
  shown: string[];
};

/** Senses of the round: needing practice first, then recurring errors, then the rest. */
export function practiceOrder(report: DailyReport): string[] {
  return [
    ...new Set([...report.needsPractice, ...report.recurringErrors.senses, ...report.senses]),
  ];
}

function quotedOrSentences(text: string): string[] {
  const quoted = [...text.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1] ?? "");
  return quoted.length > 0 ? quoted : text.split(/(?<=[.!?])\s+/).filter((p) => !p.trim().endsWith("?"));
}

/** Sentences of an exercise usable as a cloze (never a question). */
function sentencesOf(ex: Exercise, lemma: string): string[] {
  if (ex.kind === "typed") return blankSentence(ex.prompt, lemma) !== null ? [ex.prompt] : [];
  if (ex.kind !== "choice") return [];
  const texts = [...(ex.passage !== null ? [ex.passage] : []), ex.prompt];
  return texts
    .flatMap(quotedOrSentences)
    .map((p) => p.trim())
    .filter((p) => blankSentence(p, lemma) !== null);
}

/**
 * The round's questions, one per sense, at most PRACTICE_CAP. Preference per sense: an
 * unused batch exercise of a family already seen; a generated item not used today; a
 * generated cloze with a sentence not shown today; then a reused item. An unseen family is
 * never spent, since a delayed check may still need it.
 */
export function buildPracticeRound(input: PracticeInput): Exercise[] {
  const byId = new Map(input.senses.map((s) => [s.id, s]));
  const used = new Set(input.usedItemIds);
  const items: Exercise[] = [];

  for (const id of practiceOrder(input.report)) {
    if (items.length >= PRACTICE_CAP) break;
    const sense = byId.get(id);
    if (!sense) continue;
    const own = input.exercises.filter((e) => e.senseIds.includes(id));
    const seenFamilies = new Set(
      input.seen.filter((f) => f.senseId === id && !isGeneratedFamily(f.familyId)).map((f) => f.familyId),
    );
    const taken = (ex: Exercise): boolean => items.some((x) => x.id === ex.id);

    const batch = own
      .filter(
        (e) =>
          (e.kind === "typed" || e.kind === "choice") &&
          e.senseIds.length === 1 &&
          seenFamilies.has(e.familyId) &&
          !used.has(e.id) &&
          !taken(e) &&
          // Short texts (options, bare prompts) match almost anything; only sentences count.
          !exerciseTexts(e).some(
            (x) => x.trim().split(/\s+/).length > 3 && wasShown(x, input.shown, sense.lemma),
          ),
      )
      .sort((a, b) => Number(b.evidenceType === "recall") - Number(a.evidenceType === "recall"))[0];
    if (batch) {
      items.push(batch);
      continue;
    }

    const sentences = [
      sense.example,
      ...own.filter((e) => seenFamilies.has(e.familyId)).flatMap((e) => sentencesOf(e, sense.lemma)),
    ].filter((s) => blankSentence(s, sense.lemma) !== null);
    const fresh = sentences.find((s) => !wasShown(s, input.shown, sense.lemma));
    const cloze = fresh !== undefined ? genCloze(sense, { sentence: fresh, senseExercises: own }) : null;
    const others = input.senses.filter((s) => s.id !== id);
    const gloss = others.length > 0 ? genGlossChoice(sense, others) : null;

    const pick =
      (cloze && !used.has(cloze.id) && !taken(cloze) ? cloze : null) ??
      (gloss && !used.has(gloss.id) && !taken(gloss) ? gloss : null) ??
      (cloze && !taken(cloze) ? cloze : null) ??
      (gloss && !taken(gloss) ? gloss : null) ??
      (!taken({ id: `gen:cloze:${id}` } as Exercise) && sentences[0] !== undefined
        ? genCloze(sense, { sentence: sentences[0], senseExercises: own })
        : null);
    if (pick) items.push(pick);
  }
  return items;
}
