import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { grade } from "../core/grading.ts";
import { genRecall, isGeneratedFamily } from "./generatedItems.ts";
import { exercisesForTask } from "./taskExercises.ts";

const pack = loadSamplePack();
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
