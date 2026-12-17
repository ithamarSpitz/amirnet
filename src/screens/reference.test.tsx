// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { Dictionary } from "./Dictionary.tsx";
import { Notebook } from "./Notebook.tsx";

afterEach(cleanup);

const pack = loadSamplePack();
const newStore = () =>
  createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
const search = (q: string) =>
  fireEvent.change(screen.getByLabelText(t("dictionary.search")), {
    target: { value: q },
  });

function spyStore(inner: LearningStore, calls: string[]): LearningStore {
  const writes = [
    "saveSettings",
    "savePlan",
    "completeTask",
    "allocateOpportunity",
    "submitAttempt",
    "recordUnlock",
  ];
  return new Proxy(inner, {
    get(target, prop: string) {
      if (writes.includes(prop)) {
        return () => {
          calls.push(prop);
          throw new Error("write");
        };
      }
      return (target as unknown as Record<string, unknown>)[prop];
    },
  });
}

describe("Dictionary", () => {
  it("finds by lemma prefix and by Hebrew gloss", async () => {
    const remote = pack.senses.find((s) => s.id === "remote")!;
    render(<Dictionary pack={pack} store={newStore()} />);
    search("REM");
    const item = (
      await screen.findByText(remote.gloss, { exact: false })
    ).closest("li")!;
    expect(within(item).getByText("remote")).toBeTruthy();
    expect(item.textContent).toContain(t("dictionary.state.unseen"));
    cleanup();
    render(<Dictionary pack={pack} store={newStore()} />);
    search(remote.gloss.slice(1, 4));
    expect(await screen.findByText("remote")).toBeTruthy();
  });

  it("shows hint and not-found", async () => {
    render(<Dictionary pack={pack} store={newStore()} />);
    expect(screen.getByText(t("dictionary.hint"))).toBeTruthy();
    search("zzzzqq");
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();
  });

  it("reflects recorded evidence", async () => {
    const store = newStore();
    const base = {
      itemVersion: 1,
      phase: "initial" as const,
      senseIds: ["remote"],
    };
    const a = await store.allocateOpportunity({
      ...base,
      taskSlotId: "s1",
      attemptOrdinal: 1,
      itemId: "i1",
      evidenceType: "recall",
      familyId: "f1",
    });
    const b = await store.allocateOpportunity({
      ...base,
      taskSlotId: "s2",
      attemptOrdinal: 1,
      itemId: "i2",
      evidenceType: "comprehension",
      familyId: "f2",
    });
    const ok = {
      outcome: "correct" as const,
      confidence: "knew" as const,
      aided: false,
    };
    await store.submitAttempt({
      opportunityId: a,
      operationId: "00000000-0000-4000-8000-000000000001",
      ...ok,
    });
    await store.submitAttempt({
      opportunityId: b,
      operationId: "00000000-0000-4000-8000-000000000002",
      ...ok,
    });
    render(<Dictionary pack={pack} store={store} initialQuery="remote" />);
    const li = (await screen.findByText("remote")).closest("li")!;
    expect(li.textContent).toContain(t("dictionary.state.waiting"));
  });

  it("never writes", async () => {
    const calls: string[] = [];
    render(
      <Dictionary
        pack={pack}
        store={spyStore(newStore(), calls)}
        initialQuery="rem"
      />,
    );
    await screen.findByText("remote");
    expect(calls).toEqual([]);
  });
});

describe("Notebook", () => {
  it("shows the rule as not yet learned with English lemmas", async () => {
    const calls: string[] = [];
    const { container } = render(
      <Notebook pack={pack} store={spyStore(newStore(), calls)} />,
    );
    const li = (await screen.findByText(t("notebook.state.unseen"))).closest(
      "li",
    )!;
    expect(li.getAttribute("data-rule")).toBe("despite-although");
    const en = [...container.querySelectorAll("li [lang='en']")].map(
      (e) => e.textContent,
    );
    expect(en).toEqual(["despite", "although"]);
    expect(calls).toEqual([]);
  });

  it("shows the empty state", () => {
    render(<Notebook pack={{ ...pack, rules: [] }} store={newStore()} />);
    expect(screen.getByText(t("notebook.empty"))).toBeTruthy();
  });
});

describe("Dictionary reports the sentences it shows", () => {
  it("records the example of every displayed entry for the current learning day", async () => {
    const { listShown } = await import("../learning/shownSentences.ts");
    const store = newStore();
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([{ id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 }]);
    const plan = (await store.getCurrentPlan())!;
    const remote = pack.senses.find((s) => s.id === "remote")!;
    render(<Dictionary pack={pack} store={store} />);
    expect(listShown(plan.id)).not.toContain(remote.example);
    search("remote");
    await screen.findByText(remote.example);
    await waitFor(() => expect(listShown(plan.id)).toContain(remote.example));
    const despite = pack.senses.find((s) => s.id === "despite")!;
    expect(listShown(plan.id)).not.toContain(despite.example);
  });
});
