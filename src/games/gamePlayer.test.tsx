// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/index.ts";
import { GamePlayer } from "./GamePlayer.tsx";
import type { GameItem, MemoryItem, OrderItem, SortItem, TilesItem } from "./gameItems.ts";
import { readGameSave } from "./gameSave.ts";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const b = { version: 1 as const, familyId: "f", evidenceType: "comprehension" as const };
const memory: MemoryItem = {
  ...b, id: "m", senseIds: ["a", "b"], mechanic: "memory", skill: "vocabulary",
  pairs: [{ senseId: "a", english: "cat", hebrew: "\u05D7\u05EA\u05D5\u05DC" }, { senseId: "b", english: "dog", hebrew: "\u05DB\u05DC\u05D1" }],
  cards: [
    { senseId: "a", side: "en" }, { senseId: "b", side: "en" },
    { senseId: "a", side: "he" }, { senseId: "b", side: "he" },
  ],
};
const sort: SortItem = {
  ...b, id: "s", senseIds: ["a", "b"], mechanic: "sort", skill: "grammar",
  words: [
    { senseId: "a", english: "run", pos: "verb", sentence: "I run home." },
    { senseId: "b", english: "table", pos: "noun", sentence: "The table is big." },
  ],
  bins: ["noun", "verb"],
};
const order: OrderItem = {
  ...b, id: "o", senseIds: ["a"], mechanic: "order", skill: "grammar",
  answer: ["The", "big", "cat", "sat", "down"], fixedFirst: "The", fixedLast: "down", tokens: ["cat", "big", "sat"],
};
const tiles: TilesItem = {
  ...b, id: "t", senseIds: ["a"], mechanic: "tiles", skill: "vocabulary",
  lemma: "cat", letters: ["a", "c", "t"], cue: { gloss: "\u05D7\u05EA\u05D5\u05DC", pos: "noun" },
};

function setup(items: GameItem[], over: Record<string, unknown> = {}) {
  const props = {
    items, countryId: "switzerland", saveKey: "k",
    onResult: vi.fn(() => Promise.resolve()),
    onFinish: vi.fn(), onExit: vi.fn(), ...over,
  };
  const view = render(<GamePlayer {...props} />);
  return { props, view };
}
const click = (name: string | RegExp | HTMLElement, i = 0) =>
  fireEvent.click(name instanceof HTMLElement ? name : (screen.getAllByRole("button", { name })[i] as HTMLElement));
const start = () => click(t("games.start"));
const tile = (name: string) => click(new RegExp(`^${name}$`));
// Keyboard activation of a button: Enter/Space on a native button fires click.
function key(name: string | RegExp, i = 0) {
  const el = screen.getAllByRole("button", { name })[i] as HTMLElement;
  el.focus();
  expect(document.activeElement).toBe(el);
  fireEvent.keyDown(el, { key: "Enter" });
  fireEvent.click(el);
}

describe("GamePlayer", () => {
  it("shows the country mission with a default fallback and the how-to", () => {
    setup([tiles]);
    expect(screen.getByText(t("games.mission.tiles.switzerland"))).toBeTruthy();
    expect(screen.getByText(t("games.howto.tiles"))).toBeTruthy();
    cleanup();
    setup([tiles], { countryId: "atlantis" });
    expect(screen.getByText(t("games.mission.tiles.default"))).toBeTruthy();
  });

  it("shows saving, then feedback; a rejected onResult shows the error and retry resends the same result", async () => {
    let fail = true;
    let release!: () => void;
    const onResult = vi.fn(() => (fail ? Promise.reject(new Error("x")) : new Promise<void>((r) => (release = r))));
    setup([tiles], { onResult });
    start();
    tile("c"); tile("a"); tile("t");
    click(t("games.check"));
    await screen.findByRole("alert");
    expect(onResult).toHaveBeenCalledTimes(1);
    fail = false;
    click(t("games.retry"));
    expect(screen.getByText(t("games.saving"))).toBeTruthy();
    release();
    await screen.findByText(t("games.feedback.correct"));
    expect(onResult).toHaveBeenCalledTimes(2);
    expect(onResult.mock.calls[1]).toEqual(onResult.mock.calls[0]);
  });

  it("calls onFinish once after the last item", async () => {
    const { props } = setup([tiles]);
    start();
    tile("c"); tile("a"); tile("t");
    click(t("games.check"));
    click(await screen.findByRole("button", { name: t("games.continue") }));
    await waitFor(() => expect(props.onFinish).toHaveBeenCalledTimes(1));
    expect(screen.getByText(t("games.finish"))).toBeTruthy();
    expect(readGameSave("k", tiles)).toBeNull();
  });

  describe("tiles", () => {
    it("correct first check by click", async () => {
      const { props } = setup([tiles]);
      start();
      tile("c"); tile("a"); tile("t");
      click(t("games.check"));
      await screen.findByText(t("games.feedback.correct"));
      expect(props.onResult).toHaveBeenCalledWith(tiles, { mechanic: "tiles", letters: ["c", "a", "t"] });
    });
    it("wrong first check by keyboard, one more try, then the word", async () => {
      const { props } = setup([tiles]);
      key(t("games.start"));
      key(/^a$/); key(/^c$/); key(/^t$/);
      key(t("games.check"));
      await screen.findByText(t("games.feedback.incorrect"));
      expect(props.onResult).toHaveBeenCalledWith(tiles, { mechanic: "tiles", letters: ["a", "c", "t"] });
      key(t("games.tryAgain"));
      tile("t"); tile("a"); tile("c");
      click(t("games.check"));
      await screen.findByText(t("games.answer.label"));
      expect(screen.getByText("cat")).toBeTruthy();
      expect(props.onResult).toHaveBeenCalledTimes(1);
    });
    it("a second try that is right is shown as right", async () => {
      const { props } = setup([tiles]);
      start();
      tile("a"); tile("c"); tile("t");
      click(t("games.check"));
      click(await screen.findByRole("button", { name: t("games.tryAgain") }));
      tile("c"); tile("a"); tile("t");
      click(t("games.check"));
      await screen.findByText(t("games.feedback.correct"));
      expect(props.onResult).toHaveBeenCalledTimes(1);
    });
  });

  describe("order", () => {
    it("correct first check", async () => {
      const { props } = setup([order]);
      start();
      tile("big"); tile("cat"); tile("sat");
      click(t("games.check"));
      await screen.findByText(t("games.feedback.correct"));
      expect(props.onResult).toHaveBeenCalledWith(order, { mechanic: "order", tokens: ["big", "cat", "sat"] });
    });
    it("a placed tile returns; wrong by keyboard; second try; answer shown", async () => {
      const { props } = setup([order]);
      key(t("games.start"));
      tile("sat"); tile("cat");
      expect((screen.getByRole("button", { name: t("games.check") }) as HTMLButtonElement).disabled).toBe(true);
      click(/^sat$/); // a placed tile returns
      tile("sat"); // now last: cat, sat... then big
      key(/^big$/);
      key(t("games.check"));
      await screen.findByText(t("games.feedback.incorrect"));
      expect(props.onResult).toHaveBeenCalledWith(order, { mechanic: "order", tokens: ["cat", "sat", "big"] });
      click(t("games.tryAgain"));
      tile("sat"); tile("cat"); tile("big");
      click(t("games.check"));
      await screen.findByText(t("games.answer.label"));
      expect(screen.getByText("The big cat sat down")).toBeTruthy();
      expect(props.onResult).toHaveBeenCalledTimes(1);
    });
  });

  describe("sort", () => {
    const place = (word: string, bin: string) => {
      click(new RegExp(word));
      click(t(`games.pos.${bin}`));
    };
    it("correct first check; the word is highlighted", async () => {
      const { props } = setup([sort]);
      start();
      expect(document.querySelector("mark")?.textContent).toBe("run");
      place("I run home", "verb");
      place("The table", "noun");
      click(t("games.check"));
      await screen.findByText(t("games.feedback.correct"));
      expect(props.onResult).toHaveBeenCalledWith(sort, { mechanic: "sort", placements: { a: "verb", b: "noun" } });
    });
    it("wrong first check by keyboard; the wrong one returns; answer shown after the second", async () => {
      const { props } = setup([sort]);
      key(t("games.start"));
      key(/I run home/); key(t("games.pos.noun"));
      key(/The table/); key(t("games.pos.noun"));
      key(t("games.check"));
      await screen.findByText(t("games.feedback.incorrect"));
      expect(props.onResult).toHaveBeenCalledWith(sort, { mechanic: "sort", placements: { a: "noun", b: "noun" } });
      click(t("games.tryAgain"));
      // only the wrong word is back in the pool
      expect(screen.getByRole("button", { name: /I run home/ })).toBeTruthy();
      place("I run home", "noun");
      click(t("games.check"));
      await screen.findByText(t("games.answer.label"));
      expect(props.onResult).toHaveBeenCalledTimes(1);
    });
  });

  describe("memory", () => {
    const card = (n: number) => click(`${t("games.memory.card")} ${n}`);
    it("matches stay open; a mismatch turns back on the next action; counts mismatches", async () => {
      const { props } = setup([memory]);
      start();
      card(1); card(2); // cat vs dog: mismatch
      expect(screen.getByText("cat")).toBeTruthy();
      expect(screen.getByText("dog")).toBeTruthy();
      card(3); // turns the pair back
      expect(screen.queryByText("cat")).toBeNull();
      card(1); // cat en + he match (3 is open: cat he)
      expect(screen.getAllByText(/cat|\u05D7\u05EA\u05D5\u05DC/).length).toBe(2);
      expect(props.onResult).not.toHaveBeenCalled();
      card(2); card(4);
      await screen.findByText(t("games.feedback.correct"));
      expect(props.onResult).toHaveBeenCalledTimes(1);
      expect(props.onResult).toHaveBeenCalledWith(memory, { mechanic: "memory", mismatches: 1 });
      expect(screen.getByText("\u05D7\u05EA\u05D5\u05DC").getAttribute("lang")).toBe("he");
      expect(screen.getByText("cat").getAttribute("dir")).toBe("ltr");
    });
    it("many mismatches grade as wrong; no second try", async () => {
      const { props } = setup([memory]);
      key(t("games.start"));
      card(1); card(2); card(3); card(2); card(1); card(4); card(2); card(4); card(1); card(3);
      await screen.findByText(t("games.feedback.incorrect"));
      expect(props.onResult).toHaveBeenCalledWith(memory, { mechanic: "memory", mismatches: 3 });
      expect(screen.queryByRole("button", { name: t("games.tryAgain") })).toBeNull();
    });
  });

  describe("save and resume", () => {
    it("resumes mid-item after a remount, skipping the mission", () => {
      const first = setup([tiles]);
      start();
      tile("c"); tile("a");
      first.view.unmount();
      setup([tiles]);
      expect(screen.queryByRole("button", { name: t("games.start") })).toBeNull();
      // c and a are placed; only t remains in the pool
      expect(screen.getAllByRole("button", { name: /^t$/ }).length).toBe(1);
      tile("t");
      expect((screen.getByRole("button", { name: t("games.check") }) as HTMLButtonElement).disabled).toBe(false);
    });
    it("resumes memory with its mismatches and the second try number", async () => {
      const first = setup([memory]);
      start();
      click(`${t("games.memory.card")} 1`); click(`${t("games.memory.card")} 2`);
      first.view.unmount();
      setup([memory]);
      expect(screen.getByText(`${t("games.memory.mismatches")} 1`)).toBeTruthy();
      cleanup();
      localStorage.clear();
      const second = setup([tiles]);
      start();
      tile("a"); tile("c"); tile("t");
      click(t("games.check"));
      click(await screen.findByRole("button", { name: t("games.tryAgain") }));
      tile("t");
      second.view.unmount();
      const third = setup([tiles]);
      expect(screen.getByText(t("games.try.second"))).toBeTruthy();
      tile("a"); tile("c");
      click(t("games.check"));
      await screen.findByText(t("games.answer.label"));
      expect(third.props.onResult).not.toHaveBeenCalled();
    });
    it("removes the save once the result is confirmed", async () => {
      setup([tiles]);
      start();
      tile("c");
      expect(readGameSave("k", tiles)).not.toBeNull();
      tile("a"); tile("t");
      click(t("games.check"));
      await screen.findByText(t("games.feedback.correct"));
      expect(readGameSave("k", tiles)).toBeNull();
    });
    it("ignores a save of another item, another day or broken content", () => {
      const raw = (o: object) => localStorage.setItem("amirnet.game.k", JSON.stringify(o));
      const day = new Date().toISOString().slice(0, 10);
      raw({ v: 1, day, itemId: "other", mechanic: "tiles", tryNo: 1, state: { placed: [0] } });
      setup([tiles]);
      expect(screen.getByRole("button", { name: t("games.start") })).toBeTruthy();
      expect(localStorage.getItem("amirnet.game.k")).toBeNull();
      cleanup();
      raw({ v: 1, day: "2000-01-01", itemId: "t", mechanic: "tiles", tryNo: 1, state: { placed: [0] } });
      setup([tiles]);
      expect(screen.getByRole("button", { name: t("games.start") })).toBeTruthy();
      cleanup();
      raw({ v: 1, day, itemId: "t", mechanic: "tiles", tryNo: 1, state: { placed: [9, 9] } });
      setup([tiles]);
      expect(screen.getByRole("button", { name: t("games.start") })).toBeTruthy();
      expect(localStorage.getItem("amirnet.game.k")).toBeNull();
    });
  });
});
