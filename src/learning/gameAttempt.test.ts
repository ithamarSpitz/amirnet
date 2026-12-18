import { describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "../data/memoryStore";
import { genTiles } from "../games/gameItems";
import { recordGameAnswer } from "./attempt";

const sense = { id: "s1", lemma: "table", pos: "noun", gloss: "g", example: "The table is here" };

function setup() {
  const store = createMemoryStore({ now: () => new Date("2026-12-10T08:00:00Z") });
  return store;
}

describe("recordGameAnswer", () => {
  it("records a practice comprehension attempt from the grade", async () => {
    const store = setup();
    const alloc = vi.spyOn(store, "allocateOpportunity");
    const submit = vi.spyOn(store, "submitAttempt");
    const item = genTiles(sense, "s")!;
    const r = await recordGameAnswer(store, {
      taskId: "t1",
      attemptOrdinal: 1,
      item,
      result: { mechanic: "tiles", letters: [..."table"] },
      operationId: crypto.randomUUID(),
    });
    expect(r.outcome).toBe("correct");
    expect(alloc).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: "practice",
        evidenceType: "comprehension",
        itemId: item.id,
        familyId: "s1-gen-game",
        senseIds: ["s1"],
      }),
    );
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ aided: false, confidence: null, outcome: "correct" }));
    const wrong = await recordGameAnswer(store, {
      taskId: "t1",
      attemptOrdinal: 2,
      item,
      result: { mechanic: "tiles", letters: item.letters },
      operationId: crypto.randomUUID(),
    });
    expect(wrong.outcome).toBe("incorrect");
  });

  it("reuses the opportunity on a retry with the same operation id", async () => {
    const store = setup();
    const alloc = vi.spyOn(store, "allocateOpportunity");
    const item = genTiles(sense, "s")!;
    const input = {
      taskId: "t2",
      attemptOrdinal: 1,
      item,
      result: { mechanic: "tiles" as const, letters: [..."table"] },
      operationId: crypto.randomUUID(),
    };
    await recordGameAnswer(store, input);
    await recordGameAnswer(store, input);
    expect(alloc).toHaveBeenCalledTimes(1);
  });

  it("never calls the spelling store method", async () => {
    const store = setup();
    const spell = vi.spyOn(store, "recordSpellingError");
    await recordGameAnswer(store, {
      taskId: "plan:1",
      attemptOrdinal: 1,
      item: genTiles(sense, "s")!,
      result: { mechanic: "tiles", letters: ["x"] },
      operationId: crypto.randomUUID(),
    });
    expect(spell).not.toHaveBeenCalled();
  });
});
