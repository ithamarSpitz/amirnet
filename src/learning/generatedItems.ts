import type { ChoiceExercise, Exercise, MatchExercise, TypedExercise } from "../content/exercise";
import type { Cued } from "../games/templates.tsx";
import { t } from "../i18n/index.ts";
import type { SpellingCategory } from "./spelling.ts";

/** The sense data a generated exercise needs (the pack's sense with its Hebrew gloss). */
export type GenSense = { id: string; lemma: string; pos: string; gloss: string };

/** A sense with its example sentence, the source of a cloze. */
export type ClozeSense = GenSense & { example: string };

const GEN_RECALL_SUFFIX = "-gen-recall";
const GEN_FAMILY = /-gen-(recall|cloze|gloss|match|spell|game|helper|rewrite|check\d+)$/;

/** Generated families are runtime-only; they never count as "seen" for the delayed-check rule. */
export function isGeneratedFamily(familyId: string): boolean {
  return GEN_FAMILY.test(familyId);
}

const LICENCE = { source: "generated", licence: "generated", attribution: "generated at run time" };

/** The lemma and the batch recall answers of the same letter count. */
function acceptedAnswers(sense: GenSense, senseExercises: Exercise[]): string[] {
  const length = [...sense.lemma].length;
  const accepted = new Set<string>([sense.lemma]);
  for (const e of senseExercises) {
    if (e.kind !== "typed" || e.evidenceType !== "recall" || !e.senseIds.includes(sense.id)) continue;
    for (const a of e.acceptedAnswers) if ([...a].length === length) accepted.add(a);
  }
  return [...accepted];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const BLANK = "_____";

/**
 * The sentence with the lemma (whole word, any case) replaced by a blank; a sentence that
 * already holds a blank keeps it. null when the sentence has neither.
 */
export function blankSentence(sentence: string, lemma: string): string | null {
  if (/_{2,}/.test(sentence)) return sentence.replace(/_{2,}/g, BLANK);
  const re = new RegExp(`(^|[^A-Za-z])${escapeRegExp(lemma)}(?![A-Za-z])`, "i");
  if (!re.test(sentence)) return null;
  return sentence.replace(re, (_m, pre: string) => `${pre}${BLANK}`);
}

/**
 * A typed recall built at run time from sense data. The Hebrew gloss is the cue (rendered
 * from the pack); the fixed prompt text comes from the locale. Accepts the lemma and the
 * accepted answers of the sense's batch typed recall exercises, at the lemma's letter count.
 */
export function genRecall(sense: GenSense, senseExercises: Exercise[]): TypedExercise & Cued {
  const length = [...sense.lemma].length;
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
    licence: LICENCE,
    kind: "typed",
    prompt,
    promptLang: "he",
    cue: sense.gloss,
    acceptedAnswers: acceptedAnswers(sense, senseExercises),
  };
}

/**
 * A typed recall from a sentence with the target word blanked (the sense's example unless
 * another sentence is given), plus part of speech, first letter and letter count. The
 * sentence is shown left-to-right inside the Hebrew prompt.
 */
export function genCloze(
  sense: ClozeSense,
  options: { sentence?: string; senseExercises?: Exercise[] } = {},
): TypedExercise & Cued {
  const sentence = options.sentence ?? sense.example;
  const blanked = blankSentence(sentence, sense.lemma) ?? sentence;
  const length = [...sense.lemma].length;
  const first = [...sense.lemma][0] ?? "";
  const prompt = [
    t("assessment.cloze.prompt"),
    `\u2066${blanked}\u2069`,
    `${t("games.recall.pos")} ${sense.pos}.`,
    `${t("games.recall.first")} "${first}".`,
    `${t("games.recall.count")} ${length}.`,
  ].join(" ");
  return {
    id: `gen:cloze:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-cloze`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: LICENCE,
    kind: "typed",
    prompt,
    promptLang: "he",
    acceptedAnswers: acceptedAnswers(sense, options.senseExercises ?? []),
  };
}

/**
 * "Which English word means <Hebrew gloss>": the target lemma and up to three other lemmas.
 * The target is listed first; the shell shuffles the displayed order per attempt.
 */
export function genGlossChoice(sense: GenSense, others: GenSense[]): ChoiceExercise & Cued {
  const options = [sense.lemma];
  for (const o of others) {
    if (options.length >= 4) break;
    if (o.id !== sense.id && !options.includes(o.lemma)) options.push(o.lemma);
  }
  return {
    id: `gen:gloss:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-gloss`,
    senseIds: [sense.id],
    evidenceType: "comprehension",
    skill: "vocabulary",
    template: "cafe",
    licence: LICENCE,
    kind: "choice",
    passage: null,
    prompt: t("assessment.gloss.prompt"),
    promptLang: "he",
    cue: sense.gloss,
    options,
    correctIndex: 0,
    evidence: null,
  };
}

/**
 * The writing helper: show the English lemma and choose its Hebrew gloss. The caller
 * records this practice item as aided; the exercise itself never supplies evidence.
 */
export function genMeaningHelper(sense: GenSense, others: GenSense[]): ChoiceExercise & Cued {
  const options = [sense.gloss];
  for (const other of others) {
    if (options.length >= 4) break;
    if (other.id !== sense.id && !options.includes(other.gloss)) options.push(other.gloss);
  }
  return {
    id: `gen:helper:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-helper`,
    senseIds: [sense.id],
    evidenceType: "comprehension",
    skill: "vocabulary",
    template: "archive",
    licence: LICENCE,
    kind: "choice",
    passage: sense.lemma,
    prompt: t("play.helper.prompt"),
    promptLang: "he",
    options,
    correctIndex: 0,
    evidence: null,
  };
}

/** A gloss-cued rewrite with no first-letter or length hint. */
export function genRewrite(sense: GenSense, senseExercises: Exercise[] = []): TypedExercise & Cued {
  return {
    id: `gen:rewrite:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-rewrite`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: LICENCE,
    kind: "typed",
    prompt: t("games.recall.prompt"),
    promptLang: "he",
    cue: sense.gloss,
    acceptedAnswers: acceptedAnswers(sense, senseExercises),
  };
}

/**
 * A delayed check built at run time for a word whose batch families are all used up (a word
 * has at least three, but two delayed checks need two more after the two of the lesson, and
 * every failed cycle needs two more). Odd variants are a gloss-cued rewrite; even variants
 * blank the word in its example sentence (a rewrite when the example cannot be blanked).
 * Each variant has its own family, so checks stay in separate families, never one the lesson
 * exposed.
 */
export function genCheck(
  sense: GenSense & { example?: string },
  variant: number,
  senseExercises: Exercise[] = [],
): TypedExercise & Cued {
  const blanked = variant % 2 === 0 && sense.example ? blankSentence(sense.example, sense.lemma) : null;
  const first = [...sense.lemma][0] ?? "";
  const prompt =
    blanked === null
      ? t("games.recall.prompt")
      : [
          t("assessment.cloze.prompt"),
          `\u2066${blanked}\u2069`,
          `${t("games.recall.pos")} ${sense.pos}.`,
          `${t("games.recall.first")} "${first}".`,
          `${t("games.recall.count")} ${[...sense.lemma].length}.`,
        ].join(" ");
  return {
    id: `gen:check:${variant}:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-check${variant}`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: LICENCE,
    kind: "typed",
    prompt,
    promptLang: "he",
    ...(blanked === null ? { cue: sense.gloss } : {}),
    acceptedAnswers: acceptedAnswers(sense, senseExercises),
  };
}

/**
 * The senses with their first lemma each, in order (case-insensitive). A match answer is keyed
 * by the English word, so two senses of one word (bright: shiny, clever) cannot be in one match.
 */
export function distinctLemmas<T extends { lemma: string }>(senses: T[]): T[] {
  const seen = new Set<string>();
  return senses.filter((s) => {
    const key = s.lemma.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A match of up to four of the senses' lemmas with their Hebrew glosses (shown by the shell). */
export function genGlossMatch(senses: GenSense[], planId: string): MatchExercise {
  const picked = distinctLemmas(senses).slice(0, 4);
  return {
    id: `gen:match:${planId}`,
    version: 1,
    familyId: `${picked[0]?.id ?? "none"}-gen-match`,
    senseIds: picked.map((s) => s.id),
    evidenceType: "comprehension",
    skill: "vocabulary",
    template: "suitcase",
    licence: LICENCE,
    kind: "match",
    pairs: picked.map((s) => ({ english: s.lemma, senseId: s.id })),
  };
}

/**
 * A typed spelling practice item: the Hebrew gloss, part of speech, first letter and letter
 * count (hints are allowed). Practice phase, so it is not independent evidence.
 */
export function genSpellPractice(
  sense: GenSense,
  category: SpellingCategory,
  senseExercises: Exercise[] = [],
): TypedExercise & Cued {
  const length = [...sense.lemma].length;
  const first = [...sense.lemma][0] ?? "";
  const prompt = [
    t("games.recall.prompt"),
    `${t("games.recall.pos")} ${sense.pos}.`,
    `${t("games.recall.first")} "${first}".`,
    `${t("games.recall.count")} ${length}.`,
  ].join(" ");
  return {
    id: `gen:spell-practice:${category}:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-spell`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: LICENCE,
    kind: "typed",
    prompt,
    promptLang: "he",
    cue: sense.gloss,
    acceptedAnswers: acceptedAnswers(sense, senseExercises),
  };
}

/**
 * A typed transfer item: the Hebrew gloss and part of speech only (no first letter, no
 * letter count). The task offers no hint and no rule.
 */
export function genSpellTransfer(
  sense: GenSense,
  category: SpellingCategory,
  senseExercises: Exercise[] = [],
): TypedExercise & Cued {
  const prompt = [t("games.recall.prompt"), `${t("games.recall.pos")} ${sense.pos}.`].join(" ");
  return {
    id: `gen:spell-transfer:${category}:${sense.id}`,
    version: 1,
    familyId: `${sense.id}-gen-spell`,
    senseIds: [sense.id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: LICENCE,
    kind: "typed",
    prompt,
    promptLang: "he",
    cue: sense.gloss,
    acceptedAnswers: acceptedAnswers(sense, senseExercises),
  };
}
