// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { buildDayAssessment } from "./dayAssessment.ts";
import { clearShown, exerciseTexts, listShown, recordShown, wasShown } from "./shownSentences.ts";

beforeEach(() => {
  localStorage.clear();
  clearShown();
});

describe("shownSentences", () => {
  it("records per learning day without duplicates", () => {
    recordShown("p1", ["A b c.", "D e."]);
    recordShown("p1", ["A b c."]);
    recordShown("p2", ["Other."]);
    expect(listShown("p1")).toEqual(["A b c.", "D e."]);
    expect(listShown("p2")).toEqual(["Other."]);
    expect(listShown("p3")).toEqual([]);
  });

  it("falls back to memory when storage fails", () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("full");
    };
    try {
      recordShown("p1", ["Kept."]);
    } finally {
      Storage.prototype.setItem = orig;
    }
    expect(listShown("p1")).toEqual(["Kept."]);
  });

  it("clears everything on sign-out", () => {
    recordShown("p1", ["x y."]);
    clearShown();
    expect(listShown("p1")).toEqual([]);
  });

  it("takes prompt and passage of an exercise", () => {
    const pack = loadSamplePack();
    const archive = pack.exercises.find((e) => e.kind === "choice" && e.passage !== null);
    if (archive?.kind !== "choice") throw new Error("no passage exercise");
    expect(exerciseTexts(archive)).toEqual([archive.prompt, archive.passage, ...archive.options]);
  });

  it("records choice options, and the despite cloze avoids the sentence shown as an option", () => {
    const pack = loadSamplePack();
    const sense = pack.senses.find((x) => x.id === "despite");
    if (!sense) throw new Error("no despite sense");
    const played = pack.exercises.filter((e) => e.senseIds.includes("despite") && e.kind === "choice");
    const shown = played.flatMap(exerciseTexts);
    expect(wasShown(sense.example, shown)).toBe(true);
    const items = buildDayAssessment({
      planId: "p1",
      taskIds: ["learn:despite"],
      senses: pack.senses,
      exercises: pack.exercises,
      seen: [],
      shown,
    });
    const cloze = items.find((e) => e.id === "gen:cloze:despite");
    if (cloze !== undefined) {
      if (cloze.kind !== "typed") throw new Error("cloze must be typed");
      expect(wasShown(cloze.prompt.split("\n")[0] ?? "", shown)).toBe(false);
      expect(cloze.prompt).not.toContain("the rain, we reached the village");
    }
  });

  it("finds a sentence inside a shown text, ignoring case and punctuation", () => {
    expect(wasShown("the village is remote", ['He wrote: "The village is remote, so we left."'])).toBe(true);
    expect(wasShown("The village is remote.", ["Something else"])).toBe(false);
    expect(wasShown("", ["x"])).toBe(false);
  });

  it("matches a blanked shown stem against the full sentence, given the lemma", () => {
    const stem = "We had a ___ evening by the lake. (adjective, starts with lov…)";
    const example = "We had a lovely evening by the lake.";
    expect(wasShown(example, [stem], "lovely")).toBe(true);
    expect(wasShown(example, [stem])).toBe(false);
    expect(wasShown(example, ["Type the word: We had a LOVELY evening by the lake!"], "lovely")).toBe(true);
    expect(wasShown(example, ["We had a ___ morning by the sea."], "lovely")).toBe(false);
    expect(wasShown(example, ["a lovelyish evening"], "lovely")).toBe(false);
  });

  it("matches a candidate with hints around a shown sentence, given the lemma", () => {
    const candidate = "Type the word: ___ the cold, they climbed to the top. (followed by a noun phrase)";
    expect(wasShown(candidate, ["Despite the cold, they climbed to the top."], "despite")).toBe(true);
    expect(wasShown(candidate, ["despite"], "despite")).toBe(false);
    expect(wasShown(candidate, ["They climbed to the top."], "despite")).toBe(false);
  });
});
