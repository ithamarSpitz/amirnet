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
import type { EvidenceEvent } from "../core/mastery.ts";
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

describe("Dictionary", () => {
  it("is not changed by grammar rule evidence, even for a sense that carries a rule unit id", async () => {
    const store = newStore();
    const odd = { ...pack, senses: [...pack.senses, { ...pack.senses[0]!, id: "rule:ch-g01-a", lemma: "ruleword" }] };
    const first = render(<Dictionary pack={odd} store={store} initialQuery="ruleword" />);
    const before = (await screen.findByText("ruleword")).closest("li")!.textContent;
    first.unmount();
    await addRuleEvidence(store, "old:glesson:ch-g01-a");
    render(<Dictionary pack={odd} store={store} initialQuery="ruleword" />);
    const after = (await screen.findByText("ruleword")).closest("li")!;
    await new Promise((r) => setTimeout(r, 20));
    expect(after.textContent).toBe(before);
    expect(after.textContent).toContain(t("dictionary.state.unseen"));
  });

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

  it("shows grammar rules in pack order with examples and all three mastery states", async () => {
    const grammarRules = [
      {
        id: "ch-g01-unseen",
        unitId: "ch-g01",
        stage: 1,
        title: "First rule",
        body: "First body",
        examples: ["They open the journal.", "The journal is open."] as [string, string],
        exerciseIds: [],
      },
      {
        id: "ch-g01-progress",
        unitId: "ch-g01",
        stage: 1,
        title: "Second rule",
        body: "Second body",
        examples: ["She writes every day.", "She wrote yesterday."] as [string, string],
        exerciseIds: [],
      },
      {
        id: "ch-g02-learned",
        unitId: "ch-g02",
        stage: 2,
        title: "Third rule",
        body: "Third body",
        examples: ["I have lived here since May.", "I lived there in 2019."] as [string, string],
        exerciseIds: [],
      },
    ];
    const event = (
      id: string,
      senseId: string,
      phase: "initial" | "delayed",
      evidenceType: "recall" | "comprehension",
      family: string,
      submittedAt: string,
    ): EvidenceEvent => ({
      id,
      senseId,
      phase,
      evidenceType,
      itemFamilyId: family,
      submittedAt: new Date(submittedAt),
      outcome: "correct",
      confidence: "knew",
      aided: false,
      itemValid: true,
    });
    const events: EvidenceEvent[] = [
      event("p1", "rule:ch-g01-progress", "initial", "recall", "p-f1", "2027-01-01T08:00:00Z"),
      event("l1", "rule:ch-g02-learned", "initial", "recall", "l-f1", "2027-01-01T08:00:00Z"),
      event(
        "l2",
        "rule:ch-g02-learned",
        "initial",
        "comprehension",
        "l-f2",
        "2027-01-01T09:00:00Z",
      ),
      event("l3", "rule:ch-g02-learned", "delayed", "recall", "l-f3", "2027-01-02T09:00:00Z"),
      event(
        "l4",
        "rule:ch-g02-learned",
        "delayed",
        "comprehension",
        "l-f4",
        "2027-01-05T09:00:00Z",
      ),
    ];
    const store = new Proxy(newStore(), {
      get(target, property: keyof LearningStore) {
        if (property === "listEvidenceEvents") return async () => events;
        return target[property];
      },
    });
    const { container } = render(
      <Notebook pack={{ ...pack, rules: [], grammarRules }} store={store} />,
    );
    await screen.findByText(t("notebook.grammar.title"));
    const items = [...container.querySelectorAll("[data-rule]")];
    expect(items.map((item) => item.getAttribute("data-rule"))).toEqual(
      grammarRules.map(({ id }) => id),
    );
    expect(items[0]?.textContent).toContain(t("notebook.state.unseen"));
    expect(items[1]?.textContent).toContain(t("notebook.state.progress"));
    expect(items[2]?.textContent).toContain(t("notebook.state.learned"));
    expect([...items[2]!.querySelectorAll("[lang='en']")].map((node) => node.textContent)).toEqual(
      grammarRules[2]!.examples,
    );
    expect(screen.queryByText(t("notebook.empty"))).toBeNull();
  });
});

describe("Notebook keeps English in order inside Hebrew rule text", () => {
  it("isolates each English run of a grammar rule's title and body left-to-right", async () => {
    // Hebrew letters as escapes: only `src/locales/he/**` may hold Hebrew characters.
    const he = "\u05d0\u05d7\u05e8\u05d9";
    const grammarRules = [
      {
        id: "ch-g01-mixed",
        unitId: "ch-g01",
        stage: 1,
        title: `${he} going to ${he} will`,
        body: `${he} be: The lake is always calm. ${he} is.`,
        examples: ["The lake is always calm.", "We are going to swim."] as [string, string],
        exerciseIds: [],
      },
    ];
    const { container } = render(
      <Notebook pack={{ ...pack, rules: [], grammarRules }} store={newStore()} />,
    );
    await screen.findByText(t("notebook.grammar.title"));
    const item = container.querySelector("[data-rule='ch-g01-mixed']")!;
    const runs = (selector: string) =>
      [...item.querySelectorAll(`${selector} bdi`)].map((node) => [node.textContent, node.getAttribute("dir")]);
    expect(runs("h3")).toEqual([["going to", "ltr"], ["will", "ltr"]]);
    expect(runs("p")).toEqual([["be: The lake is always calm.", "ltr"], ["is", "ltr"]]);
    expect(item.querySelector("h3")?.textContent).toBe(grammarRules[0]!.title);
    expect(item.querySelector("p")?.textContent).toBe(grammarRules[0]!.body);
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
