import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { grade } from "../core/grading.ts";
import {
  ASSESSMENT_CAP,
  buildDayAssessment,
  needsAssessment,
  type DayAssessmentInput,
} from "./dayAssessment.ts";
import { isGeneratedFamily } from "./generatedItems.ts";

const pack = loadSamplePack();
const batchFamilies = new Set(pack.exercises.map((e) => e.familyId));

function input(taskIds: string[], extra: Partial<DayAssessmentInput> = {}): DayAssessmentInput {
  return {
    planId: "plan-1",
    taskIds,
    senses: pack.senses,
    exercises: pack.exercises,
    seen: [],
    shown: [],
    ...extra,
  };
}

const prefixes = (items: { id: string }[]) => items.map((e) => e.id.split(":").slice(0, 2).join(":"));

describe("needsAssessment", () => {
  it("is true for learn, recall and check tasks only", () => {
    expect(needsAssessment(["learn:a"])).toBe(true);
    expect(needsAssessment(["x", "recall:a"])).toBe(true);
    expect(needsAssessment(["check:a"])).toBe(true);
    expect(needsAssessment(["sim:1"])).toBe(false);
    expect(needsAssessment([])).toBe(false);
  });
});

describe("buildDayAssessment", () => {
  const day = ["learn:remote", "learn:despite", "check:delay", "recall:remote", "recall:despite", "assess"];

  it("builds cloze, then gloss choices, then one match, only for the day's senses", () => {
    const items = buildDayAssessment(input(day));
    expect(items.map((e) => e.id)).toEqual([
      "gen:cloze:remote",
      "gen:cloze:despite",
      "gen:cloze:delay",
      "gen:gloss:remote",
      "gen:gloss:despite",
      "gen:gloss:delay",
      "gen:match:plan-1",
    ]);
    for (const e of items) for (const id of e.senseIds) expect(["remote", "despite", "delay"]).toContain(id);
  });

  it("uses no batch family and at least three formats including written recall", () => {
    const items = buildDayAssessment(input(day));
    for (const e of items) {
      expect(isGeneratedFamily(e.familyId)).toBe(true);
      expect(batchFamilies.has(e.familyId)).toBe(false);
    }
    const formats = new Set(items.map((e) => e.template));
    expect(formats.size).toBeGreaterThanOrEqual(3);
    expect(items.some((e) => e.kind === "typed" && e.evidenceType === "recall")).toBe(true);
    expect(items.map((e) => e.familyId)).toContain("remote-gen-match");
  });

  it("with two senses still has cloze, gloss choice and match", () => {
    const items = buildDayAssessment(input(["learn:remote", "learn:despite", "recall:remote", "recall:despite"]));
    expect(new Set(items.map((e) => e.kind))).toEqual(new Set(["typed", "choice", "match"]));
  });

  it("with one sense has cloze and gloss choice (distractors from the pack) and no match", () => {
    const items = buildDayAssessment(input(["learn:remote", "recall:remote"]));
    expect(prefixes(items)).toEqual(["gen:cloze", "gen:gloss"]);
    const gloss = items[1]!;
    if (gloss.kind !== "choice") throw new Error("choice expected");
    expect(gloss.options).toHaveLength(4);
    expect(gloss.options[gloss.correctIndex]).toBe("remote");
    expect(grade(gloss, { kind: "choice", index: gloss.correctIndex })).toBe("correct");
  });

  it("takes distractors from the day first", () => {
    const items = buildDayAssessment(input(["learn:remote", "learn:despite", "learn:although", "learn:reliable"]));
    const gloss = items.find((e) => e.id === "gen:gloss:remote");
    if (gloss?.kind !== "choice") throw new Error("choice expected");
    expect([...gloss.options].sort()).toEqual(["although", "despite", "reliable", "remote"]);
  });

  it("matches up to four of the day's lemmas with their glosses", () => {
    const six = pack.senses.map((s) => `learn:${s.id}`);
    const match = buildDayAssessment(input(six)).find((e) => e.kind === "match");
    if (match?.kind !== "match") throw new Error("match expected");
    expect(match.pairs.map((p) => p.senseId)).toEqual(pack.senses.slice(0, 4).map((s) => s.id));
    expect(match.template).toBe("suitcase");
  });

  it("has no match when the day's senses share one English word, and no repeated word in a match", () => {
    type Sense = (typeof pack.senses)[number];
    const [a, b, c] = pack.senses.slice(0, 3) as [Sense, Sense, Sense];
    const twin = { ...b, id: "twin", lemma: a.lemma };
    const same = buildDayAssessment(input([`learn:${a.id}`, "learn:twin"], { senses: [a, twin] }));
    expect(same.some((e) => e.kind === "match")).toBe(false);
    const three = buildDayAssessment(input([`learn:${a.id}`, "learn:twin", `learn:${c.id}`], { senses: [a, twin, c] }));
    const match = three.find((e) => e.kind === "match");
    if (match?.kind !== "match") throw new Error("match expected");
    expect(match.pairs.map((p) => p.senseId)).toEqual([a.id, c.id]);
  });

  it("orders new words before checked words", () => {
    const items = buildDayAssessment(input(["check:remote", "learn:despite"]));
    expect(items.slice(0, 2).map((e) => e.id)).toEqual(["gen:cloze:despite", "gen:cloze:remote"]);
  });

  it("caps at 12 and gives the 12 newest words a cloze and nothing else when more are studied", () => {
    const senses = Array.from({ length: 15 }, (_, i) => ({
      id: `w${i}`,
      lemma: `word${i}`,
      pos: "noun",
      gloss: `g${i}`,
      example: `This is word${i} in a sentence.`,
    }));
    const items = buildDayAssessment({
      ...input(senses.map((s) => `learn:${s.id}`)),
      senses,
      exercises: [],
    });
    expect(items).toHaveLength(ASSESSMENT_CAP);
    expect(items.every((e) => e.id.startsWith("gen:cloze:"))).toBe(true);
    expect(items.map((e) => e.id)).toEqual(senses.slice(3).map((s) => `gen:cloze:${s.id}`));
  });

  it("never exceeds the cap with a day just under it", () => {
    const senses = Array.from({ length: 8 }, (_, i) => ({
      id: `w${i}`,
      lemma: `word${i}`,
      pos: "noun",
      gloss: `g${i}`,
      example: `This is word${i} in a sentence.`,
    }));
    const items = buildDayAssessment({ ...input(senses.map((s) => `learn:${s.id}`)), senses, exercises: [] });
    expect(items).toHaveLength(ASSESSMENT_CAP);
    expect(prefixes(items).filter((p) => p === "gen:cloze")).toHaveLength(8);
    expect(items.at(-1)?.kind).toBe("match");
  });

  it("never repeats an exercise shown that day", () => {
    const items = buildDayAssessment(input(day, { shownItemIds: ["gen:cloze:remote"] }));
    expect(items.map((e) => e.id)).not.toContain("gen:cloze:remote");
    expect(new Set(items.map((e) => e.id)).size).toBe(items.length);
  });

  it("ignores senses the app does not know", () => {
    expect(buildDayAssessment(input(["learn:nope"]))).toEqual([]);
  });
});

describe("fresh sentences", () => {
  const example = pack.senses.find((s) => s.id === "despite")!.example;
  const prompt = (id: string, items: ReturnType<typeof buildDayAssessment>) => {
    const ex = items.find((e) => e.id === id);
    return ex?.kind === "typed" ? ex.prompt : null;
  };

  it("blanks the example sentence when it was not shown", () => {
    const items = buildDayAssessment(input(["learn:despite"]));
    const p = prompt("gen:cloze:despite", items) ?? "";
    expect(p).toContain("_____ the rain, we reached the village.");
    expect(p).not.toContain("Despite the rain");
  });

  it("uses an unshown sentence of a seen family when the example was shown (Dictionary)", () => {
    const seen = [{ senseId: "despite", familyId: "fam-ex-lesson-choice" }];
    const items = buildDayAssessment(input(["learn:despite"], { shown: [example], seen }));
    const p = prompt("gen:cloze:despite", items) ?? "";
    expect(p).toContain("the train was late, the guide waited.");
    expect(p).not.toContain("the rain, we reached");
  });

  it("uses an unshown sentence of a seen typed family", () => {
    const seen = [{ senseId: "despite", familyId: "fam-ex-despite-t2" }];
    const items = buildDayAssessment(input(["learn:despite"], { shown: [example], seen }));
    expect(prompt("gen:cloze:despite", items)).toContain("They enjoyed the trip _____ the long delay.");
  });

  it("skips a sentence shown in an exercise that day", () => {
    const seen = [
      { senseId: "despite", familyId: "fam-ex-lesson-choice" },
      { senseId: "despite", familyId: "fam-ex-despite-t2" },
    ];
    const shown = [example, 'Complete: "___ the train was late, the guide waited."'];
    const items = buildDayAssessment(input(["learn:despite"], { shown, seen }));
    expect(prompt("gen:cloze:despite", items)).toContain("They enjoyed the trip");
  });

  it("treats a blanked rendition of the example as shown and never reuses it", () => {
    const blanked = "Type the word: ___ the rain, we reached the village. (followed by a noun phrase)";
    const dropped = buildDayAssessment(input(["learn:despite", "learn:remote"], { shown: [blanked] }));
    expect(dropped.map((e) => e.id)).not.toContain("gen:cloze:despite");
    expect(dropped.map((e) => e.id)).toContain("gen:gloss:despite");
    const seen = [{ senseId: "despite", familyId: "fam-ex-despite-t2" }];
    const items = buildDayAssessment(input(["learn:despite"], { shown: [blanked], seen }));
    const p = prompt("gen:cloze:despite", items) ?? "";
    expect(p).toContain("They enjoyed the trip _____ the long delay.");
    expect(p).not.toContain("the rain, we reached");
  });

  it("skips a seen stem whose full sentence was shown in the Dictionary", () => {
    const seen = [{ senseId: "despite", familyId: "fam-ex-despite-t2" }];
    const shown = [example, "They enjoyed the trip despite the long delay."];
    const items = buildDayAssessment(input(["learn:despite"], { shown, seen }));
    expect(items.map((e) => e.id)).not.toContain("gen:cloze:despite");
  });

  it("drops the cloze when no unshown sentence exists, keeping the other formats", () => {
    const items = buildDayAssessment(input(["learn:despite", "learn:remote"], { shown: [example] }));
    expect(items.map((e) => e.id)).not.toContain("gen:cloze:despite");
    expect(items.map((e) => e.id)).toContain("gen:gloss:despite");
    expect(items.map((e) => e.id)).toContain("gen:cloze:remote");
  });

  it("never uses a family the learner has not seen", () => {
    const items = buildDayAssessment(input(["learn:despite"], { shown: [example], seen: [] }));
    expect(items.map((e) => e.id)).not.toContain("gen:cloze:despite");
  });
});
