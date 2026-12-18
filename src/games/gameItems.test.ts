import { describe, expect, it } from "vitest";
import type { ClozeSense } from "../learning/generatedItems";
import { isGeneratedFamily } from "../learning/generatedItems";
import { genMemory, genOrder, genSort, genTiles, gradeGame, type GameItem } from "./gameItems";

function sense(id: string, lemma: string, pos: string, gloss: string, example?: string): ClozeSense {
  return { id, lemma, pos, gloss, example: example ?? `The ${lemma} is here with us today now` };
}

const pool: ClozeSense[] = [
  sense("a", "table", "noun", "g-table"),
  sense("b", "run", "verb", "g-run"),
  sense("c", "quick", "adjective", "g-quick"),
  sense("d", "slowly", "adverb", "g-slowly"),
  sense("e", "river", "noun", "g-river"),
  sense("f", "jump", "verb", "g-jump"),
  sense("g", "tall", "adjective", "g-tall"),
  sense("h", "often", "adverb", "g-often"),
  sense("i", "of", "preposition", "g-of"),
];

describe("genMemory", () => {
  it("builds 4-6 pairs and shuffled cards", () => {
    const m = genMemory(pool, "s")!;
    expect(m.pairs).toHaveLength(6);
    expect(m.cards).toHaveLength(12);
    expect(m.id).toBe("gen:game:memory:a+b+c+d+e+f");
    expect(m.familyId).toBe("a-gen-game");
    expect(m.skill).toBe("vocabulary");
    expect(m.evidenceType).toBe("comprehension");
    expect(m.version).toBe(1);
    expect(m.pairs[0]).toEqual({ senseId: "a", english: "table", hebrew: "g-table" });
    expect(isGeneratedFamily(m.familyId)).toBe(true);
  });
  it("takes one sense per lemma and gloss, skips blank gloss, null when too few", () => {
    const dup = [
      sense("a", "table", "noun", "x"),
      sense("b", "Table", "noun", "y"),
      sense("c", "chair", "noun", "X"),
      sense("d", "lamp", "noun", " "),
      sense("e", "door", "noun", "z"),
    ];
    expect(genMemory(dup, "s")).toBeNull();
    const ok = genMemory([...dup, sense("f", "wall", "noun", "w"), sense("g", "roof", "noun", "r")], "s")!;
    expect(ok.senseIds).toEqual(["a", "e", "f", "g"]);
  });
  it("is deterministic", () => {
    expect(genMemory(pool, "s")).toEqual(genMemory(pool, "s"));
  });
});

describe("genSort", () => {
  it("limits bins to the four classes and skips other parts of speech", () => {
    const s = genSort(pool, "s")!;
    expect(s.words).toHaveLength(8);
    expect(s.bins).toEqual(["noun", "verb", "adjective", "adverb"]);
    expect(s.words.map((w) => w.english)).not.toContain("of");
    expect(s.skill).toBe("grammar");
    expect(s.id.startsWith("gen:game:sort:")).toBe(true);
    for (const w of s.words) expect(w.sentence).toContain(w.english);
  });
  it("skips ambiguous lemmas", () => {
    const amb = [...pool, sense("x", "run", "noun", "g-run2")];
    const s = genSort(amb, "s")!;
    expect(s.words.map((w) => w.english)).not.toContain("run");
    expect(s.senseIds).not.toContain("b");
    expect(s.senseIds).not.toContain("x");
  });
  it("is null with too few bins, too few words, or sentences lacking the word", () => {
    const nouns = ["a", "b", "c", "d", "e", "f"].map((id) => sense(id, `w${id}`, "noun", `g${id}`));
    expect(genSort(nouns, "s")).toBeNull();
    expect(genSort(pool.slice(0, 5), "s")).toBeNull();
    const noWord = pool.map((p) => ({ ...p, example: "Nothing matches here at all today" }));
    expect(genSort(noWord, "s")).toBeNull();
  });
  it("is deterministic", () => {
    expect(genSort(pool, "q")).toEqual(genSort(pool, "q"));
  });
});

describe("genOrder", () => {
  const s = sense("a", "table", "noun", "g", "The old table stands near the window today");
  it("fixes first and last, shuffles the middle", () => {
    const o = genOrder(s, "s")!;
    expect(o.answer).toEqual("The old table stands near the window today".split(" "));
    expect(o.fixedFirst).toBe("The");
    expect(o.fixedLast).toBe("today");
    expect(o.tokens).toHaveLength(o.answer.length - 2);
    expect([...o.tokens].sort()).toEqual(o.answer.slice(1, -1).sort());
    expect(o.tokens).not.toEqual(o.answer.slice(1, -1));
    expect(o.id).toBe("gen:game:order:a");
    expect(o.familyId).toBe("a-gen-game");
    expect(genOrder(s, "s")).toEqual(o);
  });
  it("differs from the original for many seeds", () => {
    for (let i = 0; i < 40; i++) {
      const o = genOrder(s, `seed${i}`)!;
      expect(o.tokens).not.toEqual(o.answer.slice(1, -1));
    }
  });
  it("rejects commas and bad lengths", () => {
    expect(genOrder({ ...s, example: "The old table, stands near the window today" }, "s")).toBeNull();
    expect(genOrder({ ...s, example: "Too short here" }, "s")).toBeNull();
    expect(genOrder({ ...s, example: "a b c d e f g h i j k l m" }, "s")).toBeNull();
    expect(genOrder({ ...s, gloss: "" }, "s")).toBeNull();
  });
  it("keeps punctuation on its word", () => {
    const o = genOrder({ ...s, example: "The old table stands near the window today." }, "s")!;
    expect(o.fixedLast).toBe("today.");
  });
});

describe("genTiles", () => {
  it("shuffles letters away from the original order", () => {
    for (let i = 0; i < 40; i++) {
      const t = genTiles(sense("a", "table", "noun", "g"), `s${i}`)!;
      expect([...t.letters].sort()).toEqual([..."table"].sort());
      expect(t.letters.join("")).not.toBe("table");
    }
    const t = genTiles(sense("a", "table", "noun", "g"), "s")!;
    expect(t.cue).toEqual({ gloss: "g", pos: "noun" });
    expect(t.id).toBe("gen:game:tiles:a");
    expect(t.skill).toBe("vocabulary");
    expect(genTiles(sense("a", "table", "noun", "g"), "s")).toEqual(t);
  });
  it("handles repeated letters and rejects multi-word lemmas", () => {
    expect(genTiles(sense("a", "aa", "noun", "g"), "s")!.letters).toEqual(["a", "a"]);
    expect(genTiles(sense("a", "ice cream", "noun", "g"), "s")).toBeNull();
    expect(genTiles(sense("a", "table", "noun", " "), "s")).toBeNull();
  });
});

describe("gradeGame", () => {
  it("memory: correct up to the number of pairs in mismatches", () => {
    const m = genMemory(pool, "s")!;
    expect(gradeGame(m, { mechanic: "memory", mismatches: 6 })).toBe("correct");
    expect(gradeGame(m, { mechanic: "memory", mismatches: 7 })).toBe("incorrect");
  });
  it("sort: all placements must be right", () => {
    const s = genSort(pool, "s")!;
    const right = Object.fromEntries(s.words.map((w) => [w.senseId, w.pos]));
    expect(gradeGame(s, { mechanic: "sort", placements: right })).toBe("correct");
    const first = s.words[0]!.senseId;
    expect(gradeGame(s, { mechanic: "sort", placements: { ...right, [first]: "x" } })).toBe("incorrect");
    expect(gradeGame(s, { mechanic: "sort", placements: {} })).toBe("incorrect");
  });
  it("order: fixed ends plus tokens must equal the answer", () => {
    const o = genOrder(sense("a", "table", "noun", "g", "The old table stands near the window today"), "s")!;
    const mid = o.answer.slice(1, -1);
    expect(gradeGame(o, { mechanic: "order", tokens: mid })).toBe("correct");
    expect(gradeGame(o, { mechanic: "order", tokens: o.tokens })).toBe("incorrect");
    expect(gradeGame(o, { mechanic: "order", tokens: mid.slice(1) })).toBe("incorrect");
  });
  it("tiles: letters must spell the lemma", () => {
    const t = genTiles(sense("a", "table", "noun", "g"), "s")!;
    expect(gradeGame(t, { mechanic: "tiles", letters: [..."table"] })).toBe("correct");
    expect(gradeGame(t, { mechanic: "tiles", letters: t.letters })).toBe("incorrect");
  });
  it("a result of another mechanic is incorrect", () => {
    const t = genTiles(sense("a", "table", "noun", "g"), "s")! as GameItem;
    expect(gradeGame(t, { mechanic: "memory", mismatches: 0 })).toBe("incorrect");
  });
});
