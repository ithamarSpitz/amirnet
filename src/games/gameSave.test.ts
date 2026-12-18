// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { clearGameSaves, readGameSave, removeGameSave, writeGameSave } from "./gameSave.ts";
import type { GameItem } from "./gameItems.ts";

const item: GameItem = {
  id: "gen:game:tiles:s1", version: 1, familyId: "s1-gen-game", senseIds: ["s1"], evidenceType: "comprehension",
  mechanic: "tiles", skill: "vocabulary", lemma: "cat", letters: ["a", "c", "t"], cue: { gloss: "x", pos: "noun" },
};
const other: GameItem = { ...item, id: "gen:game:tiles:s2" };
const KEY = "amirnet.game.k";

beforeEach(() => localStorage.clear());

describe("gameSave", () => {
  it("round-trips a save", () => {
    writeGameSave("k", item, 2, { placed: [1] });
    const s = readGameSave("k", item);
    expect(s?.tryNo).toBe(2);
    expect(s?.state).toEqual({ placed: [1] });
    expect(s?.mechanic).toBe("tiles");
  });
  it("drops and removes an other-day save", () => {
    writeGameSave("k", item, 1, { placed: [] });
    const raw = JSON.parse(localStorage.getItem(KEY) as string);
    localStorage.setItem(KEY, JSON.stringify({ ...raw, day: "2000-01-01" }));
    expect(readGameSave("k", item)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("drops and removes a broken save", () => {
    localStorage.setItem(KEY, "{nope");
    expect(readGameSave("k", item)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("drops and removes a save of another item", () => {
    writeGameSave("k", other, 1, { placed: [] });
    expect(readGameSave("k", item)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("removes a save and clears all saves", () => {
    writeGameSave("k", item, 1, { placed: [] });
    removeGameSave("k");
    expect(localStorage.getItem(KEY)).toBeNull();
    writeGameSave("a", item, 1, { placed: [] });
    writeGameSave("b", item, 1, { placed: [] });
    localStorage.setItem("unrelated", "1");
    clearGameSaves();
    expect(readGameSave("a", item)).toBeNull();
    expect(readGameSave("b", item)).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("1");
  });
});
