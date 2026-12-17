import type { Exercise, TypedExercise } from "../content/exercise";
import type { Cued } from "../games/templates.tsx";
import { t } from "../i18n/index.ts";

/** The sense data a generated exercise needs (the pack's sense with its Hebrew gloss). */
export type GenSense = { id: string; lemma: string; pos: string; gloss: string };

const GEN_RECALL_SUFFIX = "-gen-recall";

/** Generated families are runtime-only; they never count as "seen" for the delayed-check rule. */
export function isGeneratedFamily(familyId: string): boolean {
  return familyId.endsWith(GEN_RECALL_SUFFIX);
}

/**
 * A typed recall built at run time from sense data. The Hebrew gloss is the cue (rendered
 * from the pack); the fixed prompt text comes from the locale. Accepts the lemma and the
 * accepted answers of the sense's batch typed recall exercises, at the lemma's letter count.
 */
export function genRecall(sense: GenSense, senseExercises: Exercise[]): TypedExercise & Cued {
  const length = [...sense.lemma].length;
  const accepted = new Set<string>([sense.lemma]);
  for (const e of senseExercises) {
    if (e.kind !== "typed" || e.evidenceType !== "recall" || !e.senseIds.includes(sense.id)) continue;
    for (const a of e.acceptedAnswers) if ([...a].length === length) accepted.add(a);
  }
  const first = [...sense.lemma][0] ?? "";
  const prompt = [
    t("games.recall.prompt"),
    `${t("games.recall.pos")} ${sense.pos}.`,
    `${t("games.recall.first")} "${first}".`,
    `${t("games.recall.count")} ${length}.`,
  ].join(" ");
  return {
    id: `gen:recall:${sense.id}`,
    version: 1,
    familyId: `${sense.id}${GEN_RECALL_SUFFIX}`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: { source: "generated", licence: "generated", attribution: "generated at run time" },
    kind: "typed",
    prompt,
    promptLang: "he",
    cue: sense.gloss,
    acceptedAnswers: [...accepted],
  };
}
