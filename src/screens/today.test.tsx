// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "../data/memoryStore.ts";
import { StoreError, type LearningStore } from "../data/learningStore.ts";
import type { TaskKind } from "../core/planner.ts";
import { t } from "../i18n/index.ts";
import { Setup } from "./Setup.tsx";
import { Today } from "./Today.tsx";
import { loadSamplePack } from "../content/samplePack.ts";
import { planCurrent } from "../learning/planToday.ts";
import { isSetTask, sensesShownBy } from "../learning/taskExercises.ts";

afterEach(cleanup);

const NOW = new Date("2026-12-11T08:00:00Z");
const SENSES = ["s1", "s2"];
const mk = () => createMemoryStore({ now: () => NOW });

describe("Setup", () => {
  it("disables save until weekday and time are chosen, then stores them", async () => {
    const store = mk();
    const onDone = vi.fn();
    render(<Setup store={store} onDone={onDone} />);
    const save = screen.getByRole("button", {
      name: t("setup.save"),
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(t("setup.examDate")), {
      target: { value: "2027-03-15" },
    });
    fireEvent.change(screen.getByLabelText(t("setup.weekday")), {
      target: { value: "2" },
    });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(t("setup.reminder")), {
      target: { value: "19:30" },
    });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const s = await store.getSettings();
    expect(s?.simulationWeekday).toBe(2);
    expect(s?.reminderTime).toBe("19:30");
    expect(s?.examDate).toBe("2027-03-15");
  });
});

describe("task kind labels", () => {
  it("has a Hebrew label for every task kind", () => {
    const kinds: Record<TaskKind, true> = {
      prior_learner_action: true,
      due_review: true,
      matured_assigned_check: true,
      assigned_replacement: true,
      unassigned_new_skill: true,
      unassigned_new_sense: true,
      server_only_pending: true,
      simulation_obligation: true,
      optional_existing_practice: true,
      same_day_recall: true,
      day_assessment: true,
      spelling_practice: true,
      spelling_transfer: true,
      game: true,
      skill_practice: true,
      grammar_lesson: true,
      grammar_check: true,
    };
    for (const k of Object.keys(kinds)) {
      const label = t(`today.kind.${k}`);
      expect(label).not.toMatch(/^\[\[/);
      expect(label.length).toBeGreaterThan(0);
    }
  });
});

function expectMinutes(total: number) {
  const el = screen.getByTestId("stat-minutes");
  expect(el.textContent).toBe(`${total} ${t("today.stat.minutesUnit")}`);
  expect(el.querySelector(".today-stat-number")?.textContent).toBe(String(total));
}

/** Learn, check, recall and spelling tasks show as one practice-set row. */
const rowCount = (tasks: { taskId: string }[]) =>
  tasks.filter((x) => !isSetTask(x.taskId)).length + (tasks.some((x) => isSetTask(x.taskId)) ? 1 : 0);

describe("Today", () => {
  it("asks fatigue when it is null and reports the chosen option", () => {
    const store = mk();
    const onFatigue = vi.fn();
    render(
      <Today
        store={store}
        countryId="switzerland"
        senseIds={SENSES}
        fatigue={null}
        onFatigue={onFatigue}
      />,
    );
    expect(screen.getByText(t("today.fatigue.question"))).toBeTruthy();
    expect(screen.queryByText(t("today.loading"))).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: t("today.fatigue.normal") }),
    );
    expect(onFatigue).toHaveBeenCalledWith("normal");
  });

  it("loads the plan at once when fatigue is already set", async () => {
    const store = mk();
    render(
      <Today
        store={store}
        countryId="switzerland"
        senseIds={SENSES}
        fatigue="normal"
        onFatigue={vi.fn()}
      />,
    );
    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
    await screen.findByText(t("today.plan.explain"));
    const plan = (await store.getPlan("2026-12-11"))!;
    expect(plan.tasks.length).toBeGreaterThan(0);
    const total = plan.tasks.reduce((s, x) => s + x.minutes, 0);
    expect(screen.getAllByRole("listitem")).toHaveLength(rowCount(plan.tasks));
    expect(document.querySelectorAll("li")).toHaveLength(rowCount(plan.tasks));
    expect(screen.getByText(t("today.kind.practice_set").replace("{k}", "1"), { selector: "strong" })).toBeTruthy();
    expectMinutes(total);
  });

  it("isolates the tasks stat as left-to-right", async () => {
    const store = mk();
    render(
      <Today
        store={store}
        countryId="switzerland"
        senseIds={SENSES}
        fatigue="normal"
        onFatigue={vi.fn()}
      />,
    );
    await screen.findByText(t("today.plan.explain"));
    const plan = (await store.getPlan("2026-12-11"))!;
    const ltr = screen.getByTestId("stat-tasks").querySelector('[dir="ltr"]');
    expect(ltr?.textContent).toBe(`0 / ${rowCount(plan.tasks)}`);
  });

  it("renders tasks in position order even when the store returns them shuffled", async () => {
    const base = mk();
    await base.savePlan([
      { id: "a", kind: "due_review", minutes: 2 },
      { id: "b", kind: "matured_assigned_check", minutes: 3 },
      { id: "c", kind: "unassigned_new_sense", minutes: 6 },
    ]);
    const plan = (await base.getPlan("2026-12-11"))!;
    const store: LearningStore = {
      ...base,
      getPlan: async (day) => {
        const p = await base.getPlan(day);
        return p ? { ...p, tasks: [...p.tasks].reverse() } : p;
      },
    };
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    await screen.findByText(t("today.plan.explain"));
    const expected = [...plan.tasks]
      .sort((a, b) => a.position - b.position)
      .map(
        (x) =>
          `${t(`today.kind.${x.kind}`)} · ${x.minutes} ${t("today.minutes")}`,
      );
    const shown = screen
      .getAllByRole("listitem")
      .map((li) => li.querySelector(".today-task-sub")?.textContent ?? "");
    expect(shown).toEqual(expected);
  });

  it("links the hero to the current set while any set task is pending", async () => {
    const store = mk();
    const { planToday } = await import("../learning/planToday.ts");
    const plan = await planToday(store, SENSES);
    const [first] = [...plan.tasks].sort((a, b) => a.position - b.position);
    await store.completeTask(plan.id, first!.taskId);
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    await screen.findByText(t("today.plan.explain"));
    expect(screen.queryAllByText(new RegExp(t("today.done")))).toHaveLength(0);
    // The set row stays pending as a whole, so its minutes still count.
    expectMinutes(plan.tasks.reduce((s, x) => s + x.minutes, 0));
    expect(screen.getByRole("link", { name: t("today.start") }).getAttribute("href")).toBe("#set");
  });

  it("marks the set done once all its tasks are done and moves on to the assessment", async () => {
    const store = mk();
    const { planToday } = await import("../learning/planToday.ts");
    const plan = await planToday(store, SENSES);
    for (const x of plan.tasks) if (isSetTask(x.taskId)) await store.completeTask(plan.id, x.taskId);
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    await screen.findByText(t("today.plan.explain"));
    expect(screen.getAllByText(new RegExp(t("today.done")))).toHaveLength(1);
    expect(screen.getByRole("link", { name: t("today.assessment.start") }).getAttribute("href")).toBe("#assessment");
  });

  it("names the set after the answers already given", async () => {
    const store = mk();
    const { planToday } = await import("../learning/planToday.ts");
    const plan = await planToday(store, SENSES);
    for (let i = 0; i < 10; i++) {
      const opportunityId = await store.allocateOpportunity({
        taskSlotId: `${plan.id}:set|filler:gen:gloss:s1`,
        attemptOrdinal: i + 1,
        itemId: "gen:gloss:s1",
        itemVersion: 1,
        evidenceType: "comprehension",
        phase: "practice",
        familyId: "s1-gen-gloss",
        senseIds: ["s1"],
      });
      await store.submitAttempt({ opportunityId, operationId: crypto.randomUUID(), outcome: "correct", confidence: null, aided: false });
    }
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    await screen.findByText(t("today.plan.explain"));
    expect(screen.getByText(t("today.kind.practice_set").replace("{k}", "1"), { selector: "strong" })).toBeTruthy();
    expect(screen.getByText(new RegExp(t("today.done")))).toBeTruthy();
    expect(screen.getAllByText(t("today.kind.practice_set").replace("{k}", "2"), { selector: "strong" })).toHaveLength(1);
  });

  it("shows offline message and recovers on retry", async () => {
    const base = mk();
    let down = true;
    const store: LearningStore = {
      ...base,
      serverNow: async () => {
        if (down) throw new StoreError("offline");
        return base.serverNow();
      },
    };
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      t("today.offline"),
    );
    down = false;
    fireEvent.click(screen.getByRole("button", { name: t("today.retry") }));
    await screen.findByText(t("today.plan.explain"));
  });

  it("shows the completion message and only the report link when all tasks are done", async () => {
    const store = mk();
    const { planToday } = await import("../learning/planToday.ts");
    const plan = await planToday(store, SENSES);
    for (const x of plan.tasks) await store.completeTask(plan.id, x.taskId);
    await store.markDayAssessed(plan.id);
    render(
      <Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />,
    );
    await screen.findByText(t("today.plan.explain"));
    expect(screen.getByText(t("today.complete"))).toBeTruthy();
    const actions = screen.getAllByRole("link").map((l) => l.getAttribute("href")).filter((h) => h !== "#journal");
    expect(actions).toEqual(["#report"]);
    expect(screen.queryByText(t("today.nextDay"))).toBeNull();
  });
});

describe("Today same-day recall placement", () => {
  // Sample pack: the learn task for "cancel" shows "remote" in its exercises.
  const IDS = ["remote", "despite", "cancel", "delay"];

  it("without the content lookup the recall would follow the task that shows its word", async () => {
    const plan = await planCurrent(mk(), IDS, () => true, () => []);
    const ids = plan.tasks.map((x) => x.taskId);
    expect(ids.indexOf("recall:remote")).toBe(ids.indexOf("learn:cancel") + 1);
  });

  it("places recalls with the app content when no lookup is passed (exposure rule)", async () => {
    const store = mk();
    render(<Today store={store} countryId="switzerland" senseIds={IDS} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    const plan = (await store.getCurrentPlan())!;
    const ids = [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId);
    const pack = loadSamplePack();
    expect(sensesShownBy("learn:cancel", pack.exercises, pack.senses)).toContain("remote");
    for (const senseId of IDS) {
      const learn = ids.indexOf(`learn:${senseId}`);
      const recall = ids.indexOf(`recall:${senseId}`);
      expect(recall).toBeGreaterThan(learn);
      const between = ids.slice(learn + 1, recall);
      const shown = between.map((id) => sensesShownBy(id, pack.exercises, pack.senses).includes(senseId));
      const lastShown = shown.lastIndexOf(true);
      if (lastShown >= 0) {
        const after = between.slice(lastShown + 1).filter((id) => !id.endsWith(`:${senseId}`));
        expect(after.length).toBeGreaterThanOrEqual(1);
      }
    }
    expect(ids.indexOf("recall:remote")).toBeGreaterThan(ids.indexOf("learn:cancel") + 1);
  });
});

describe("Today and the day's assessment", () => {
  async function studied() {
    const store = mk();
    const { planToday } = await import("../learning/planToday.ts");
    const plan = await planToday(store, SENSES);
    return { store, plan };
  }

  it("shows the assessment as the remaining task until it is done", async () => {
    const { store, plan } = await studied();
    for (const x of plan.tasks) if (x.taskId !== "assess") await store.completeTask(plan.id, x.taskId);
    render(<Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    const link = screen.getByRole("link", { name: t("today.assessment.start") });
    expect(link.getAttribute("href")).toBe("#assessment");
    expect(screen.queryByText(t("today.complete"))).toBeNull();
    expect(screen.queryByText(t("today.nextDay"))).toBeNull();
    expect(plan.tasks.at(-1)?.taskId).toBe("assess");
  });

  it("keeps offering the assessment when its task is done but the day is not marked", async () => {
    const { store, plan } = await studied();
    for (const x of plan.tasks) await store.completeTask(plan.id, x.taskId);
    render(<Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    expect(screen.getByRole("link", { name: t("today.assessment.start") })).toBeTruthy();
    expect(screen.queryByText(t("today.complete"))).toBeNull();
  });

  it("marks a finished day with no assessment task as assessed", async () => {
    const store = mk();
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.startLearningDay(0, [{ id: "rev:x", kind: "due_review", minutes: 3 }]);
    const plan = (await store.getCurrentPlan())!;
    await store.completeTask(plan.id, "rev:x");
    render(<Today store={store} countryId="switzerland" senseIds={[]} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.complete"));
    expect((await store.getCurrentPlan())!.assessedAt).not.toBeNull();
  });
});

describe("Today dashboard", () => {
  const country = t("journal.country.switzerland");

  it("shows only the country in the hero before the fatigue answer, with no action or plan", () => {
    render(<Today store={mk()} countryId="switzerland" senseIds={SENSES} fatigue={null} onFatigue={vi.fn()} />);
    const eyebrow = document.querySelector(".today-hero-eyebrow")!.textContent!;
    expect(eyebrow).toContain(country);
    expect(eyebrow).not.toContain(t("today.day"));
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(t("today.plan.title"))).toBeNull();
    const guide = document.querySelector(".today-guide") as HTMLElement;
    expect(within(guide).getAllByRole("button")).toHaveLength(4);
    expect(within(guide).getByText(t("today.fatigue.question"))).toBeTruthy();
  });

  it("shows the country and learning day, the stats and the hero link after the answer", async () => {
    const store = mk();
    render(<Today store={store} countryId="england" senseIds={SENSES} fatigue="tired" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    const plan = (await store.getCurrentPlan())!;
    const eyebrow = document.querySelector(".today-hero-eyebrow")!.textContent!;
    expect(eyebrow).toContain(t("journal.country.england"));
    expect(eyebrow).toContain(`${t("today.day")} ${plan.seq}`);
    const total = plan.tasks.reduce((n, x) => n + x.minutes, 0);
    expectMinutes(total);
    expect(screen.getByText(`0 / ${rowCount(plan.tasks)}`)).toBeTruthy();
    const guide = document.querySelector(".today-guide") as HTMLElement;
    expect(within(guide).getByText(`${t("today.fatigue.shown")} ${t("today.fatigue.tired")}`)).toBeTruthy();
    expect(within(guide).queryAllByRole("button")).toHaveLength(0);
    const hero = document.querySelector(".today-hero") as HTMLElement;
    expect(within(hero).getByRole("link", { name: t("today.start") })).toBeTruthy();
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toContain("#journal");
    const items = screen.getAllByRole("listitem");
    expect(items[0]!.textContent).toContain(t("today.next"));
    expect(items[1]!.textContent).not.toContain(t("today.next"));
  });

  it("puts the assessment and report links in the hero", async () => {
    const { planToday } = await import("../learning/planToday.ts");
    const store = mk();
    const plan = await planToday(store, SENSES);
    for (const x of plan.tasks) if (x.taskId !== "assess") await store.completeTask(plan.id, x.taskId);
    render(<Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    const hero = document.querySelector(".today-hero") as HTMLElement;
    expect(within(hero).getByRole("link", { name: t("today.assessment.start") })).toBeTruthy();
    cleanup();
    await store.completeTask(plan.id, "assess");
    await store.markDayAssessed(plan.id);
    render(<Today store={store} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.complete"));
    const hero2 = document.querySelector(".today-hero") as HTMLElement;
    expect(within(hero2).getByRole("link", { name: t("today.report") })).toBeTruthy();
  });

  it("renders the illustrations hidden from assistive technology", async () => {
    render(<Today store={mk()} countryId="switzerland" senseIds={SENSES} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.plan.explain"));
    const svgs = document.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThanOrEqual(3);
    for (const svg of svgs) expect(svg.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Today grammar", () => {
  const grammar = {
    current: [
      {
        id: "ch-g01-a",
        unitId: "ch-g01",
        stage: 1,
        title: "t",
        body: "b",
        examples: ["One two three four five six.", "One two three four five seven."] as [string, string],
        exerciseIds: [],
      },
    ],
    rules: [] as never[],
    exercises: ["choice", "typed", "choice"].map((kind, i) => ({
      id: `e${i}`,
      version: 1,
      familyId: `f${i}`,
      senseIds: ["rule:ch-g01-a"],
      evidenceType: kind === "typed" ? "recall" : "comprehension",
      skill: "grammar",
      template: kind === "typed" ? "word_factory" : "cafe",
      licence: { source: "t", licence: "t", attribution: "t" },
      kind,
      prompt: "p",
      ...(kind === "typed"
        ? { acceptedAnswers: ["x"] }
        : { passage: null, options: ["a", "b"], correctIndex: 0, evidence: null }),
    })) as never[],
  };

  it("labels the grammar lesson and plans none without grammar data", async () => {
    const withGrammar = mk();
    render(<Today store={withGrammar} countryId="switzerland" senseIds={[]} grammar={grammar} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.kind.grammar_lesson"), { selector: "strong" });
    cleanup();
    const without = mk();
    render(<Today store={without} countryId="switzerland" senseIds={[]} fatigue="normal" onFatigue={vi.fn()} />);
    await screen.findByText(t("today.empty"));
  });
});
