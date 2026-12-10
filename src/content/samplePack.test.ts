import { describe, expect, it } from "vitest";
import { loadSamplePack, packProblems, type SamplePack } from "./samplePack";

const copy = (): SamplePack => structuredClone(loadSamplePack());

describe("sample pack", () => {
  it("has no problems", () => {
    expect(packProblems(loadSamplePack())).toEqual([]);
  });

  it("covers six senses, every template, and an archive evidence slice", () => {
    const pack = loadSamplePack();
    expect(pack.senses).toHaveLength(6);
    for (const t of ["suitcase", "cafe", "archive", "word_factory"]) {
      expect(pack.exercises.some((e) => e.template === t)).toBe(true);
    }
    const archive = pack.exercises.find((e) => e.template === "archive");
    expect(archive?.kind).toBe("choice");
    if (archive?.kind === "choice" && archive.evidence && archive.passage) {
      const slice = archive.passage.slice(archive.evidence.start, archive.evidence.end);
      expect(slice.trim().length).toBeGreaterThan(0);
    } else {
      throw new Error("archive exercise needs a passage and evidence");
    }
  });

  it("names a missing gloss", () => {
    const pack = copy();
    const s = pack.senses[0]!;
    s.gloss = "";
    expect(packProblems(pack).some((p) => p.includes(`"${s.id}"`) && p.includes("gloss"))).toBe(true);
  });

  it("names a missing option explanation", () => {
    const pack = copy();
    const id = Object.keys(pack.explanations)[0]!;
    pack.explanations[id]!.pop();
    expect(packProblems(pack).some((p) => p.includes(`"${id}"`))).toBe(true);
    const gone = copy();
    delete gone.explanations[id];
    expect(packProblems(gone).some((p) => p.includes(`"${id}"`))).toBe(true);
  });

  it("reports a sense with only two families", () => {
    const pack = copy();
    const id = "cancel";
    pack.exercises = pack.exercises.filter((e) => e.id !== "ex-cancel-t1" && e.id !== "ex-cancel-t2");
    expect(packProblems(pack).some((p) => p.includes(`"${id}"`) && p.includes("three"))).toBe(true);
  });
});
