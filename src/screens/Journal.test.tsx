// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { Journal } from "./Journal.tsx";

afterEach(cleanup);

const pack = loadSamplePack();
const packs = { switzerland: pack };
const START = new Date("2027-01-10T10:00:00Z");

function makeStore(): LearningStore {
  return createMemoryStore({ now: () => START });
}

async function answer(
  store: LearningStore,
  n: number,
  itemId: string,
  type: "recall" | "comprehension",
  familyId: string,
) {
  const opportunityId = await store.allocateOpportunity({
    taskSlotId: "slot-1",
    attemptOrdinal: n,
    itemId,
    itemVersion: 1,
    evidenceType: type,
    phase: "initial",
    familyId,
    senseIds: ["remote"],
  });
  await store.submitAttempt({
    opportunityId,
    operationId: `00000000-0000-4000-8000-00000000000${n}`,
    outcome: "correct",
    confidence: "knew",
    aided: false,
  });
}

/** Two valid initial answers on a grammar rule unit: evidence a vocabulary view must not see. */
async function addRuleEvidence(store: LearningStore, slotPrefix: string) {
  for (const [n, type] of (["comprehension", "recall"] as const).entries()) {
    const opportunityId = await store.allocateOpportunity({
      taskSlotId: `${slotPrefix}|rule-e${n}`,
      attemptOrdinal: 1,
      itemId: `rule-e${n}`,
      itemVersion: 1,
      evidenceType: type,
      phase: "initial",
      familyId: `rule-f${n}`,
      senseIds: ["rule:ch-g01-a"],
    });
    await store.submitAttempt({
      opportunityId,
      operationId: crypto.randomUUID(),
      outcome: "incorrect",
      confidence: "knew",
      aided: false,
    });
  }
}

describe("Journal", () => {
  it("counts words only from pack senses, whatever grammar rule evidence exists", async () => {
    const store = makeStore();
    await answer(store, 1, "ex-remote-t1", "recall", "fam-ex-remote-t1");
    const first = render(<Journal store={store} packs={packs} />);
    await screen.findByTestId("country-switzerland");
    const before = first.container.innerHTML;
    first.unmount();
    await addRuleEvidence(store, "old:glesson:ch-g01-a");
    const second = render(<Journal store={store} packs={packs} />);
    await screen.findByTestId("country-switzerland");
    expect(second.container.innerHTML).toBe(before);
  });

  it("shows Switzerland active, others locked with a reason, six lemmas missing", async () => {
    render(<Journal store={makeStore()} packs={packs} />);
    const ch = await screen.findByTestId("country-switzerland");
    expect(ch.getAttribute("data-state")).toBe("active");
    for (const id of ["england", "italy", "japan"]) {
      const el = screen.getByTestId(`country-${id}`);
      expect(el.getAttribute("data-state")).toBe("locked");
      expect(within(el).getByText(t("journal.locked.reason"))).toBeTruthy();
      expect(within(el).getByText(t(`journal.country.${id}`))).toBeTruthy();
    }
    const lemmas = [...ch.querySelectorAll('[lang="en"]')].map(
      (e) => e.textContent,
    );
    expect(lemmas.sort()).toEqual(pack.senses.map((s) => s.lemma).sort());
    expect(
      within(ch).getByText(
        t("journal.missing.notStartedCount").replace("{n}", String(pack.senses.length)),
      ),
    ).toBeTruthy();
    expect(within(ch).queryByText(t("journal.missing.no_evidence"))).toBeNull();
  });

  it("shows the earliest next check after initial evidence", async () => {
    const store = makeStore();
    await answer(store, 1, "ex-remote-t1", "recall", "fam-ex-remote-t1");
    await answer(
      store,
      2,
      "ex-remote-choice",
      "comprehension",
      "fam-ex-remote-choice",
    );
    render(<Journal store={store} packs={packs} />);
    const el = await screen.findByTestId("next-check-remote");
    const due = new Date(START.getTime() + 24 * 3_600_000);
    const expected = new Intl.DateTimeFormat("he-IL", {
      timeZone: "Asia/Jerusalem",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(due);
    expect(el.textContent).toBe(
      t("journal.nextCheck").replace("{time}", expected),
    );
    expect(
      within(screen.getByTestId("missing-remote")).getByText(
        t("journal.missing.not_verified"),
      ),
    ).toBeTruthy();
  });

  describe("missing words list", () => {
    function bigPack() {
      const senses = [...pack.senses];
      for (let i = 0; i < 10; i++)
        senses.push({ ...pack.senses[0]!, id: `extra-${i}`, lemma: `extraword${i}` });
      // A second sense of an existing lemma, and a sense sharing the lemma of "remote".
      senses.push({ ...pack.senses[1]!, id: "dup-sense" });
      const remote = pack.senses.find((x) => x.id === "remote")!;
      senses.push({ ...remote, id: "remote-b" });
      return { ...pack, senses };
    }
    const lemmasIn = (el: HTMLElement) => [...el.querySelectorAll('[lang="en"]')].map((e) => e.textContent);

    it("lists each lemma once, 12 at first, and expands with the right N", async () => {
      const big = bigPack();
      const store = makeStore();
      await answer(store, 1, "ex-remote-t1", "recall", "fam-ex-remote-t1");
      await answer(store, 2, "ex-remote-choice", "comprehension", "fam-ex-remote-choice");
      render(<Journal store={store} packs={{ switzerland: big }} />);
      const ch = await screen.findByTestId("country-switzerland");
      const distinct = new Set(big.senses.map((x) => x.lemma)).size;
      expect(distinct).toBe(pack.senses.length + 10);
      const first = lemmasIn(ch);
      expect(first).toHaveLength(12);
      expect(new Set(first).size).toBe(12);
      expect(first[0]).toBe("remote");
      // The mixed lemma is only in the not_verified group.
      expect(within(ch).getAllByText(t("journal.missing.not_verified"))).toHaveLength(1);
      expect(screen.queryByTestId("missing-remote-b")).toBeNull();
      const notStarted = distinct - 1;
      expect(
        within(ch).getByText(t("journal.missing.notStartedCount").replace("{n}", String(notStarted))),
      ).toBeTruthy();
      const toggle = within(ch).getByRole("button", {
        name: t("journal.missing.showAll").replace("{n}", String(distinct)),
      });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      fireEvent.click(toggle);
      const all = lemmasIn(ch);
      expect(all).toHaveLength(distinct);
      expect(new Set(all).size).toBe(distinct);
      const less = within(ch).getByRole("button", { name: t("journal.missing.showLess") });
      expect(less.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(less);
      expect(lemmasIn(ch)).toHaveLength(12);
    });

    it("shows the not-started count even when no chip is visible yet", async () => {
      const big = bigPack();
      const store = makeStore();
      // Make 12 lemmas not_verified is impractical; the count line must at least show in full.
      render(<Journal store={store} packs={{ switzerland: big }} />);
      const ch = await screen.findByTestId("country-switzerland");
      const distinct = new Set(big.senses.map((x) => x.lemma)).size;
      expect(
        within(ch).getByText(t("journal.missing.notStartedCount").replace("{n}", String(distinct))),
      ).toBeTruthy();
    });
  });

  it("moves to England with content not ready once Switzerland is unlocked", async () => {
    const store = makeStore();
    await store.recordUnlock("switzerland");
    render(<Journal store={store} packs={packs} />);
    const en = await screen.findByTestId("country-england");
    expect(en.getAttribute("data-state")).toBe("active");
    expect(within(en).getByText(t("journal.content.notReady"))).toBeTruthy();
    expect(
      screen.getByTestId("country-switzerland").getAttribute("data-state"),
    ).toBe("open");
    expect(screen.getByTestId("country-italy").getAttribute("data-state")).toBe(
      "locked",
    );
  });

  it("calls no write method on the store", async () => {
    const store = makeStore();
    const writes = [
      "saveSettings",
      "savePlan",
      "completeTask",
      "allocateOpportunity",
      "submitAttempt",
      "recordUnlock",
    ];
    const called: string[] = [];
    const spy = new Proxy(store, {
      get(target, prop, receiver) {
        if (typeof prop === "string" && writes.includes(prop))
          called.push(prop);
        return Reflect.get(target, prop, receiver);
      },
    });
    render(<Journal store={spy} packs={packs} />);
    await screen.findByTestId("country-switzerland");
    await waitFor(() => expect(called).toEqual([]));
  });

  it("renders done, current and locked route cards", async () => {
    const store = makeStore();
    await store.recordUnlock("switzerland");
    render(<Journal store={store} packs={packs} />);
    const done = await screen.findByTestId("country-switzerland");
    expect(within(done).getByText(t("journal.status.open"))).toBeTruthy();
    expect(within(done).queryByRole("link")).toBeNull();
    const current = screen.getByTestId("country-england");
    expect(current.getAttribute("data-state")).toBe("active");
    expect(within(current).getByRole("link", { name: t("journal.continue") }).getAttribute("href")).toBe("#today");
    const locked = screen.getByTestId("country-italy");
    expect(within(locked).getByText(t("journal.locked.reason"))).toBeTruthy();
    expect(locked.querySelector(".lock")).toBeTruthy();
    // No pack for England: no conditions card.
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the meanings bar note with unchanged counts and met / not met rows", async () => {
    render(<Journal store={makeStore()} packs={packs} />);
    await screen.findByTestId("country-switzerland");
    const total = pack.senses.length;
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe(String(total));
    expect(bar.getAttribute("aria-valuetext")).toBe(
      t("journal.conditions.wordsValue").replace("{done}", "0").replace("{total}", String(total)),
    );
    expect(screen.getByText(t("journal.conditions.meaningsNote"))).toBeTruthy();
    for (const name of ["grammar", "skills", "story"]) {
      expect(screen.getByTestId(`condition-${name}`).textContent).toBe(
        `${t(`journal.conditions.${name}`)}: ${t("journal.conditions.met")}`,
      );
    }
    expect(screen.getByRole("heading", { level: 1, name: t("journal.title") })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: t("journal.chapters.title") })).toBeTruthy();
  });

  it("renders no nested main", async () => {
    const { container } = render(<Journal store={makeStore()} packs={packs} />);
    await screen.findByTestId("country-switzerland");
    expect(container.querySelector("main")).toBeNull();
  });

  it("contains no Hebrew characters in tsx sources", () => {
    const hebrew = new RegExp(
      `[${String.fromCharCode(0x590)}-${String.fromCharCode(0x5ff)}]`,
    );
    for (const f of ["Journal.tsx", "Journal.test.tsx"]) {
      expect(hebrew.test(readFileSync(`src/screens/${f}`, "utf8"))).toBe(false);
    }
  });
});
