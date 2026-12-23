import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { grade } from "../core/grading.ts";
import {
  blankSentence,
  genCloze,
  genGlossChoice,
  genGlossMatch,
  genMeaningHelper,
  genRecall,
  genRewrite,
  genSpellPractice,
  genSpellTransfer,
  isGeneratedFamily,
} from "./generatedItems.ts";
import { t } from "../i18n/index.ts";
import { exercisesForTask } from "./taskExercises.ts";

const pack = loadSamplePack();
type Sense = (typeof pack.senses)[number];
const sense = pack.senses[0]!;
const own = pack.exercises.filter((e) => e.senseIds.includes(sense.id));

describe("genRecall", () => {
  const ex = genRecall(sense, own);

  it("builds a typed word_factory recall with generated ids", () => {
    expect(ex.kind).toBe("typed");
    expect(ex.id).toBe(`gen:recall:${sense.id}`);
    expect(ex.familyId).toBe(`${sense.id}-gen-recall`);
    expect(ex.version).toBe(1);
    expect(ex.evidenceType).toBe("recall");
    expect(ex.template).toBe("word_factory");
    expect(ex.senseIds).toEqual([sense.id]);
  });

  it("cues with the gloss, part of speech, first letter and letter count", () => {
    expect(ex.cue).toBe(sense.gloss);
    expect(ex.prompt).toContain(sense.pos);
    expect(ex.prompt).toContain(`"${sense.lemma[0]}"`);
    expect(ex.prompt).toContain(String(sense.lemma.length));
    expect(ex.prompt).not.toContain(sense.lemma);
  });

  it("accepts the lemma and batch answers of the same letter count only", () => {
    expect(ex.acceptedAnswers).toContain(sense.lemma);
    const batch = own.flatMap((e) => (e.kind === "typed" && e.evidenceType === "recall" ? e.acceptedAnswers : []));
    for (const a of batch) {
      expect(ex.acceptedAnswers.includes(a)).toBe(a.length === sense.lemma.length);
    }
    expect(grade(ex, { kind: "typed", text: sense.lemma })).toBe("correct");
    expect(grade(ex, { kind: "typed", text: `${sense.lemma}xx` })).toBe("incorrect");
  });

  it("adds a same-length batch variant", () => {
    const extra = { ...own.find((e) => e.kind === "typed")!, acceptedAnswers: ["abcd", "abcde"] } as typeof own[number];
    const g = genRecall({ ...sense, lemma: "wxyz" }, [{ ...extra, senseIds: [sense.id], evidenceType: "recall" }]);
    expect(g.acceptedAnswers.sort()).toEqual(["abcd", "wxyz"]);
  });

  it("is recognised as generated and ignored by the delayed-check family rule", () => {
    expect(isGeneratedFamily(ex.familyId)).toBe(true);
    expect(isGeneratedFamily(own[0]!.familyId)).toBe(false);
    const families = [...new Set(own.map((e) => e.familyId))];
    const last = families[families.length - 1]!;
    const seen = [
      ...families.slice(0, -1).map((familyId) => ({ senseId: sense.id, familyId })),
      { senseId: sense.id, familyId: ex.familyId },
    ];
    expect(exercisesForTask(`check:${sense.id}`, pack.exercises, seen)[0]?.exercise.familyId).toBe(last);
  });

  it("is what a recall task plays, in phase initial", () => {
    const items = exercisesForTask(`recall:${sense.id}`, pack.exercises, [], pack.senses);
    expect(items.map((i) => [i.exercise.id, i.phase])).toEqual([[ex.id, "initial"]]);
    expect(exercisesForTask("recall:nope", pack.exercises, [], pack.senses)).toEqual([]);
  });
});

describe("writing help items", () => {
  it("builds the aided meaning helper with Hebrew gloss choices", () => {
    const ex = genMeaningHelper(sense, pack.senses.slice(1));
    expect(ex.id).toBe(`gen:helper:${sense.id}`);
    expect(ex.familyId).toBe(`${sense.id}-gen-helper`);
    expect(ex.kind).toBe("choice");
    expect(ex.passage).toBe(sense.lemma);
    expect(ex.options[ex.correctIndex]).toBe(sense.gloss);
    expect(ex.options).toHaveLength(4);
    expect(isGeneratedFamily(ex.familyId)).toBe(true);
  });

  it("builds an unaided rewrite without a first-letter or length hint", () => {
    const ex = genRewrite(sense, own);
    expect(ex.id).toBe(`gen:rewrite:${sense.id}`);
    expect(ex.familyId).toBe(`${sense.id}-gen-rewrite`);
    expect(ex.kind).toBe("typed");
    expect(ex.cue).toBe(sense.gloss);
    expect(ex.prompt).not.toContain(`"${sense.lemma[0]}"`);
    expect(ex.prompt).not.toContain(String(sense.lemma.length));
    expect(ex.acceptedAnswers).toContain(sense.lemma);
    expect(isGeneratedFamily(ex.familyId)).toBe(true);
  });
});

describe("assessment items", () => {
  it("builds a cloze with the target blanked and the recall hints", () => {
    const ex = genCloze(sense);
    expect(ex.id).toBe(`gen:cloze:${sense.id}`);
    expect(ex.familyId).toBe(`${sense.id}-gen-cloze`);
    expect(ex.kind).toBe("typed");
    expect(ex.evidenceType).toBe("recall");
    expect(ex.prompt).toContain(sense.pos);
    expect(ex.prompt).toContain(`"${sense.lemma[0]}"`);
    expect(ex.prompt).toContain(String(sense.lemma.length));
    expect(ex.prompt).toContain("_____");
    expect(ex.prompt.toLowerCase()).not.toContain(sense.example.toLowerCase());
    expect(grade(ex, { kind: "typed", text: sense.lemma })).toBe("correct");
    expect(isGeneratedFamily(ex.familyId)).toBe(true);
  });

  it("blanks whole words only", () => {
    expect(blankSentence("Remotely remote.", "remote")).toBe("Remotely _____.");
    expect(blankSentence("Nothing here.", "remote")).toBeNull();
    expect(blankSentence("The ___ valley", "remote")).toBe("The _____ valley");
  });

  it("builds a gloss choice with the lemma and up to three others", () => {
    const others = pack.senses.slice(1);
    const ex = genGlossChoice(sense, others);
    expect(ex.id).toBe(`gen:gloss:${sense.id}`);
    expect(ex.familyId).toBe(`${sense.id}-gen-gloss`);
    expect(ex.cue).toBe(sense.gloss);
    expect(ex.options).toHaveLength(4);
    expect(ex.options[ex.correctIndex]).toBe(sense.lemma);
    expect(new Set(ex.options).size).toBe(4);
  });

  it("builds a match of at most four pairs", () => {
    const ex = genGlossMatch(pack.senses, "plan-9");
    expect(ex.id).toBe("gen:match:plan-9");
    expect(ex.familyId).toBe(`${pack.senses[0]!.id}-gen-match`);
    expect(ex.template).toBe("suitcase");
    expect(ex.pairs).toHaveLength(4);
    expect(ex.senseIds).toEqual(ex.pairs.map((p) => p.senseId));
  });

  it("never puts two senses of one English word in a match (answers are keyed by the word)", () => {
    const [a, b, c, d, e] = pack.senses.slice(0, 5) as [Sense, Sense, Sense, Sense, Sense];
    const twin = { ...b, id: "twin", lemma: a.lemma.toUpperCase() };
    const ex = genGlossMatch([a, twin, b, c, d, e], "plan-10");
    const words = ex.pairs.map((p) => p.english.toLowerCase());
    expect(new Set(words).size).toBe(words.length);
    expect(ex.pairs.map((p) => p.senseId)).not.toContain("twin");
    expect(ex.pairs).toHaveLength(4);
  });
});

describe("genSpellPractice and genSpellTransfer", () => {
  const cat = "double_missing" as const;
  const practice = genSpellPractice(sense, cat, own);
  const transfer = genSpellTransfer(sense, cat, own);

  it("builds typed recall items with generated ids and the spell family", () => {
    expect(practice.id).toBe(`gen:spell-practice:${cat}:${sense.id}`);
    expect(transfer.id).toBe(`gen:spell-transfer:${cat}:${sense.id}`);
    for (const ex of [practice, transfer]) {
      expect(ex.kind).toBe("typed");
      expect(ex.familyId).toBe(`${sense.id}-gen-spell`);
      expect(ex.evidenceType).toBe("recall");
      expect(ex.template).toBe("word_factory");
      expect(ex.senseIds).toEqual([sense.id]);
      expect(ex.cue).toBe(sense.gloss);
      expect(ex.acceptedAnswers).toContain(sense.lemma);
      expect(grade(ex, { kind: "typed", text: sense.lemma })).toBe("correct");
    }
  });

  it("gives the first letter and letter count only in practice", () => {
    expect(practice.prompt).toContain(`"${sense.lemma[0]}"`);
    expect(practice.prompt).toContain(String([...sense.lemma].length));
    expect(transfer.prompt).toContain(sense.pos);
    expect(transfer.prompt).not.toContain(t("games.recall.first"));
    expect(transfer.prompt).not.toContain(t("games.recall.count"));
    expect(transfer.prompt).not.toContain(`"${sense.lemma[0]}"`);
  });

  it("makes the spell family ignored by the delayed-check rule", () => {
    expect(isGeneratedFamily(practice.familyId)).toBe(true);
    expect(isGeneratedFamily(transfer.familyId)).toBe(true);
  });
});
