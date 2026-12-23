// The end-of-day assessment (DEC-35 item 06): a short set of fresh questions on the words
// of one learning day, built only from generated items so no batch family is spent.

import type { Exercise } from "../content/exercise";
import type { SeenFamily } from "../data/learningStore";
import {
  blankSentence,
  genCloze,
  genGlossChoice,
  distinctLemmas,
  genGlossMatch,
  isGeneratedFamily,
  type ClozeSense,
} from "./generatedItems";
import { wasShown } from "./shownSentences";

export const ASSESSMENT_TASK_ID = "assess";
export const ASSESSMENT_CAP = 12;

export type DayAssessmentInput = {
  planId: string;
  /** Every task id of the learning day, in plan order. */
  taskIds: string[];
  /** Every sense the app can show (the day's senses and the distractor pool). */
  senses: ClozeSense[];
  /** Batch exercises, the source of further sentences. */
  exercises: Exercise[];
  seen: SeenFamily[];
  /** Sentences shown during this learning day. */
  shown: string[];
  /** Ids of exercises already shown during this learning day. */
  shownItemIds?: string[];
};

/** Whether a plan needs an assessment: it has a learn, recall or check task. */
export function needsAssessment(taskIds: string[]): boolean {
  return taskIds.some((id) => id.startsWith("learn:") || id.startsWith("recall:") || id.startsWith("check:"));
}

function idsWithPrefix(taskIds: string[], prefix: string): string[] {
  return taskIds.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
}

/** Sentences of an exercise that can serve as a cloze: quoted or plain, never a question. */
function sentencesOf(ex: Exercise, lemma: string): string[] {
  const texts: string[] = [];
  if (ex.kind === "typed") return blankSentence(ex.prompt, lemma) !== null ? [ex.prompt] : [];
  if (ex.kind === "choice") {
    if (ex.passage !== null) texts.push(ex.passage);
    texts.push(ex.prompt);
  }
  const out: string[] = [];
  for (const text of texts) {
    const quoted = [...text.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1] ?? "");
    const parts =
      quoted.length > 0 ? quoted : text.split(/(?<=[.!?])\s+/).filter((p) => !p.trim().endsWith("?"));
    for (const p of parts) if (blankSentence(p.trim(), lemma) !== null) out.push(p.trim());
  }
  return out;
}

type Chosen = { sentence: string; exercises: Exercise[] };

/** The sentence for a sense's cloze, or null when every candidate was already shown. */
function clozeSentence(sense: ClozeSense, input: DayAssessmentInput): Chosen | null {
  const own = input.exercises.filter((e) => e.senseIds.includes(sense.id));
  if (blankSentence(sense.example, sense.lemma) !== null && !wasShown(sense.example, input.shown, sense.lemma)) {
    return { sentence: sense.example, exercises: own };
  }
  // Another sentence only from a family the learner has already seen, so no unseen family is spent.
  const seenFamilies = new Set(
    input.seen.filter((f) => f.senseId === sense.id && !isGeneratedFamily(f.familyId)).map((f) => f.familyId),
  );
  for (const e of own) {
    if (!seenFamilies.has(e.familyId)) continue;
    for (const sentence of sentencesOf(e, sense.lemma)) {
      if (!wasShown(sentence, input.shown, sense.lemma)) return { sentence, exercises: own };
    }
  }
  return null;
}

/**
 * The assessment items in order: one cloze per studied sense (new words first, then checked
 * words), then gloss choices, then one gloss match. The total never exceeds the cap; the
 * cap wins over the formats.
 */
export function buildDayAssessment(input: DayAssessmentInput): Exercise[] {
  const byId = new Map(input.senses.map((s) => [s.id, s]));
  const known = (id: string): boolean => byId.has(id);
  const newIds = idsWithPrefix(input.taskIds, "learn:").filter(known);
  const checkedIds = idsWithPrefix(input.taskIds, "check:")
    .filter(known)
    .filter((id) => !newIds.includes(id));
  // More studied senses than the cap: the newest words get the questions.
  const studied = [...newIds.slice(-ASSESSMENT_CAP), ...checkedIds].slice(0, ASSESSMENT_CAP);
  const day = [...new Set([...newIds, ...checkedIds])];
  const shownIds = new Set(input.shownItemIds ?? []);

  const items: Exercise[] = [];
  const add = (ex: Exercise): void => {
    if (!shownIds.has(ex.id) && items.length < ASSESSMENT_CAP) items.push(ex);
  };

  for (const id of studied) {
    const sense = byId.get(id) as ClozeSense;
    const chosen = clozeSentence(sense, input);
    if (chosen) add(genCloze(sense, { sentence: chosen.sentence, senseExercises: chosen.exercises }));
  }

  const withMatch =
    day.length >= 2 && day.length <= ASSESSMENT_CAP && distinctLemmas(studied.map((id) => byId.get(id) as ClozeSense)).length >= 2;
  const glossRoom = ASSESSMENT_CAP - items.length - (withMatch ? 1 : 0);
  const pool = [...day.map((id) => byId.get(id) as ClozeSense), ...input.senses.filter((s) => !day.includes(s.id))];
  if (day.length <= ASSESSMENT_CAP) {
    let added = 0;
    for (const id of studied) {
      if (added >= glossRoom) break;
      const sense = byId.get(id) as ClozeSense;
      const others = pool.filter((s) => s.id !== id);
      if (others.length === 0) continue;
      add(genGlossChoice(sense, others));
      added++;
    }
  }
  if (withMatch) add(genGlossMatch(studied.map((id) => byId.get(id) as ClozeSense), input.planId));
  return items;
}
