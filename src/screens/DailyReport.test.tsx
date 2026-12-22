// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { LearningStore } from "../data/learningStore.ts";
import App from "../App.tsx";
import { t } from "../i18n/index.ts";
import { genCloze } from "../learning/generatedItems.ts";
import { recordAnswer } from "../learning/attempt.ts";
import { clearAssessmentSessions, readSession, sessionKey } from "../learning/assessmentSession.ts";
import { practiceAssessmentId } from "../learning/practiceAgain.ts";
import { clearShown } from "../learning/shownSentences.ts";
import { DailyReport } from "./DailyReport.tsx";
import { DayAssessment } from "./DayAssessment.tsx";

const pack = loadSamplePack();
const NOW = new Date("2027-01-10T10:00:00Z");

beforeEach(() => {
  localStorage.clear();
  clearAssessmentSessions();
  clearShown();
  window.location.hash = "";
});
afterEach(cleanup);

function exercise(id: string) {
  return pack.exercises.find((e) => e.id === id)!;
}

async function answer(store: LearningStore, planId: string, task: string, id: string, response: Parameters<typeof recordAnswer>[1]["response"], phase: "initial" | "practice") {
  const ex = exercise(id);
  await recordAnswer(store, {
    taskId: `${planId}:${task}`,
    attemptOrdinal: 1,
    exercise: ex,
    phase,
    response,
    confidence: "knew",
    aided: false,
    operationId: crypto.randomUUID(),
  });
}

/** An assessed learning day: remote went well, despite had a wrong typed answer. */
async function assessedDay() {
  const store = createMemoryStore({ now: () => new Date(NOW) });
  await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
  await store.startLearningDay(0, [
    { id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 },
    { id: "learn:despite", kind: "unassigned_new_sense", minutes: 6 },
    { id: "assess", kind: "day_assessment", minutes: 4 },
  ]);
  const plan = (await store.getCurrentPlan())!;
  await answer(store, plan.id, "learn:remote", "ex-remote-choice", { kind: "choice", index: (exercise("ex-remote-choice") as { correctIndex: number }).correctIndex }, "initial");
  await answer(store, plan.id, "learn:remote", "ex-remote-t1", { kind: "typed", text: "remote" }, "practice");
  await answer(store, plan.id, "learn:despite", "ex-despite-choice", { kind: "choice", index: (exercise("ex-despite-choice") as { correctIndex: number }).correctIndex }, "initial");
  await answer(store, plan.id, "learn:despite", "ex-despite-t1", { kind: "typed", text: "wrong" }, "practice");
  // The assessment: remote right, despite wrong.
  for (const [id, text] of [["remote", "remote"], ["despite", "wrong"]] as const) {
    const sense = pack.senses.find((x) => x.id === id)!;
    await recordAnswer(store, {
      taskId: `${plan.id}:assess`,
      attemptOrdinal: 1,
      exercise: genCloze(sense),
      phase: "practice",
      response: { kind: "typed", text },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
  }
  for (const x of plan.tasks) await store.completeTask(plan.id, x.taskId);
  await store.markDayAssessed(plan.id);
  return { store, plan: (await store.getCurrentPlan())! };
}

describe("DailyReport", () => {
  it("shows the day's words, same-day results and a not-yet-confirmed long-term status", async () => {
    const { store } = await assessedDay();
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.title"));
    expect(screen.getByText(/remote, despite/)).toBeTruthy();
    expect(screen.getByText(t("report.sameDay.heading"))).toBeTruthy();
    expect(screen.getAllByText(new RegExp(t("report.longTerm.notYet"))).length).toBe(2);
    expect(screen.getByRole("button", { name: t("report.practice.again") })).toBeTruthy();
    expect(screen.getByRole("button", { name: t("report.nextDay") })).toBeTruthy();
  });

  it("renders the per-word meaning and spelling table with both total lines", async () => {
    const { store } = await assessedDay();
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByRole("heading", { name: t("report.wordSkills.heading") });
    const table = screen.getByRole("table");
    expect(table.textContent).toContain("remote");
    expect(table.textContent).toContain("despite");
    expect(screen.getByText(new RegExp(`^${t("report.wordSkills.total.meaning")}:`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`^${t("report.wordSkills.total.spelling")}:`))).toBeTruthy();
    expect(screen.getAllByText(t("report.wordSkills.focus.writing")).length).toBeGreaterThan(0);
  });

  it("says no detail was recorded for a day without attempts", async () => {
    const store = createMemoryStore({ now: () => new Date(NOW) });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.startLearningDay(0, [{ id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 }]);
    const plan = (await store.getCurrentPlan())!;
    await store.completeTask(plan.id, "learn:remote");
    await store.markDayAssessed(plan.id);
    render(<DailyReport store={store} pack={pack} seq={1} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.noDetail"));
  });

  it("practise again: a weak-first round that leaves the day, its assessment and assessed_at unchanged", async () => {
    const { store, plan } = await assessedDay();
    const before = await store.listPlanAttempts(plan.id);
    render(<DayAssessment store={store} pack={pack} mode="practice" onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    const key = sessionKey("account", practiceAssessmentId(plan.id, 1), plan.localDay);
    await waitFor(() => expect(readSession(key)).not.toBeNull());
    const order = readSession(key)!.order;
    // despite was wrong, so it comes first.
    expect(order[0]).toMatch(/despite/);
    expect(order.length).toBe(2);
    for (const id of order) {
      const ex = readSession(key)!.exercises!.find((e) => e.id === id)!;
      if (ex.kind === "typed") {
        fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: ex.senseIds[0] } });
        fireEvent.click(screen.getByText(t("games.typed.submit")));
      } else {
        fireEvent.click(await screen.findByRole("button", { name: ex.senseIds[0]! }));
      }
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      fireEvent.click(await screen.findByText(t("games.continue")));
      if (id !== order[order.length - 1]) fireEvent.click(await screen.findByText(t("games.start")));
    }
    await waitFor(async () => expect((await store.listPlanAttempts(plan.id)).length).toBe(before.length + 2));
    const after = await store.listPlanAttempts(plan.id);
    const added = after.slice(before.length);
    for (const a of added) {
      expect(a.phase).toBe("practice");
      expect(a.taskSlotId.startsWith(`${plan.id}:practice1|`)).toBe(true);
    }
    expect(after.slice(0, before.length)).toEqual(before);
    const now = (await store.getCurrentPlan())!;
    expect(now.assessedAt).toEqual(plan.assessedAt);
    expect(now.tasks).toEqual(plan.tasks);
  });

  it("resumes an open practice round after a refresh instead of starting the next one", async () => {
    const { store, plan } = await assessedDay();
    const first = render(<DayAssessment store={store} pack={pack} mode="practice" onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    const key = sessionKey("account", practiceAssessmentId(plan.id, 1), plan.localDay);
    await waitFor(() => expect(readSession(key)).not.toBeNull());
    const order = readSession(key)!.order;
    first.unmount();
    render(<DayAssessment store={store} pack={pack} mode="practice" onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    expect(readSession(key)!.order).toEqual(order);
    expect(readSession(sessionKey("account", practiceAssessmentId(plan.id, 2), plan.localDay))).toBeNull();
  });
});

describe("report routes in the app", () => {
  it("starts the next learning day from the report on the same date and opens Today on it", async () => {
    const { store } = await assessedDay();
    window.location.hash = "#report";
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: t("report.nextDay") }));
    await screen.findByText(t("today.fatigue.question"));
    fireEvent.click(screen.getByText(t("today.fatigue.normal")));
    await waitFor(() => expect(screen.getByText(`${t("today.day")} 2`)).toBeTruthy());
    expect((await store.getCurrentPlan())!.seq).toBe(2);
    expect(window.location.hash).toBe("#today");
  });

  it("shows a past day's report at report/<seq> without the next-day actions", async () => {
    const { store } = await assessedDay();
    await store.startLearningDay(1, [{ id: "learn:cancel", kind: "unassigned_new_sense", minutes: 6 }]);
    window.location.hash = "#report/1";
    render(<App store={store} />);
    await screen.findByText(`${t("report.day")} 1`);
    expect(screen.getByText(/remote, despite/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t("report.nextDay") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("report.practice.again") })).toBeNull();
  });

  it("links to the report from an assessed day on Today", async () => {
    const { store } = await assessedDay();
    window.location.hash = "#today";
    render(<App store={store} />);
    fireEvent.click(await screen.findByText(t("today.fatigue.normal")));
    const link = await screen.findByRole("link", { name: t("today.report") });
    expect(link.getAttribute("href")).toBe("#report");
    expect(screen.queryByText(t("today.nextDay"))).toBeNull();
  });

  async function spellingOnlyDay(failSpelling = false) {
    const base = createMemoryStore({ now: () => new Date(NOW) });
    await base.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await base.startLearningDay(0, [{ id: "spell:double_missing:1", kind: "unassigned_new_sense", minutes: 5 }]);
    const plan = (await base.getCurrentPlan())!;
    for (const [n, outcome] of [["a", "correct"], ["b", "incorrect"]] as const) {
      const opportunityId = await base.allocateOpportunity({
        taskSlotId: `${plan.id}:spell:double_missing:1|gen:spell-practice:double_missing:${n}`,
        attemptOrdinal: 1,
        itemId: `gen:spell-practice:double_missing:${n}`,
        itemVersion: 1,
        evidenceType: "recall",
        phase: "practice",
        familyId: `fam-${n}`,
        senseIds: ["remote"],
      });
      await base.submitAttempt({ opportunityId, operationId: crypto.randomUUID(), outcome, confidence: "knew", aided: false });
    }
    await base.completeTask(plan.id, "spell:double_missing:1");
    await base.markDayAssessed(plan.id);
    if (!failSpelling) return base;
    return new Proxy(base, {
      get: (target, key) =>
        key === "listSpellingErrors" ? () => Promise.reject(new Error("down")) : (target as never)[key],
    }) as LearningStore;
  }

  it("a day with only spelling tasks shows the spelling part, not the no-detail line", async () => {
    const store = await spellingOnlyDay();
    render(<DailyReport store={store} pack={pack} seq={1} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.spelling.heading"));
    expect(screen.queryByText(t("report.noDetail"))).toBeNull();
    expect(screen.getByText(t("report.spelling.none"))).toBeTruthy();
    expect(screen.getByText(new RegExp(`${t("report.spelling.practice")} 1 ${t("report.of")} 2`))).toBeTruthy();
    // Spelling slots are not study results.
    expect(screen.queryByText(t("report.sameDay.heading"))).toBeNull();
  });

  it("keeps the report and shows a not-available line when a spelling read fails", async () => {
    const { store: good } = await assessedDay();
    const store = new Proxy(good, {
      get: (target, key) =>
        key === "listSpellingErrors" ? () => Promise.reject(new Error("down")) : (target as never)[key],
    }) as LearningStore;
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.spelling.unavailable"));
    expect(screen.getByText(t("report.sameDay.heading"))).toBeTruthy();
  });

  it("shows the neutral spelling line when no pattern had an error that day", async () => {
    const { store } = await assessedDay();
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.spelling.none"));
    expect(screen.getByText(t("report.sameDay.heading"))).toBeTruthy();
  });
});

describe("DailyReport games line", () => {
  async function gameDay() {
    const store = createMemoryStore({ now: () => new Date(NOW) });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.startLearningDay(0, [
      { id: "game:order:a+b", kind: "game", minutes: 3 },
      { id: "game:memory:a+b+c+d", kind: "game", minutes: 3 },
    ]);
    const plan = (await store.getCurrentPlan())!;
    for (const [i, outcome] of (["correct", "incorrect"] as const).entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `${plan.id}:game:order:a+b|gen:game:order:${i}`,
        attemptOrdinal: 1,
        itemId: `gen:game:order:${i}`,
        itemVersion: 1,
        evidenceType: "comprehension",
        phase: "practice",
        familyId: `f${i}-gen-game`,
        senseIds: ["a"],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome, confidence: null, aided: false });
    }
    for (const x of plan.tasks) await store.completeTask(plan.id, x.taskId);
    await store.markDayAssessed(plan.id);
    return store;
  }

  it("shows games played and first checks right, and no study detail", async () => {
    const store = await gameDay();
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.games.heading"));
    expect(screen.getByText(new RegExp(`${t("report.games.played")} 1\\. ${t("report.games.right")} 1 ${t("report.of")} 2`))).toBeTruthy();
    expect(screen.queryByText(t("report.noDetail"))).toBeNull();
    expect(screen.queryByText(t("report.sameDay.heading"))).toBeNull();
  });

  it("draws result bars with a text equivalent, keeps same-day and long-term apart, no nested main", async () => {
    const { store } = await assessedDay();
    const { container } = render(<DailyReport store={store} pack={pack} seq={1} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.sameDay.heading"));
    expect(screen.getByRole("img", { name: t("report.chart.summary") })).toBeTruthy();
    expect(screen.getByText(new RegExp(`${t("report.assessment")} \\d+ ${t("report.of")} \\d+`))).toBeTruthy();
    const sameDay = screen.getByRole("heading", { name: t("report.sameDay.heading") }).closest("section");
    const longTerm = screen.getByRole("heading", { name: t("report.longTerm.heading") }).closest("section");
    expect(sameDay).not.toBe(longTerm);
    expect(container.querySelector("main")).toBeNull();
  });
});

describe("DailyReport grammar line", () => {
  async function addGrammar(store: LearningStore, planId: string, task: string, outcomes: ("correct" | "incorrect")[]) {
    for (const [i, outcome] of outcomes.entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `${planId}:${task}|g${i}`,
        attemptOrdinal: 1,
        itemId: `g${i}`,
        itemVersion: 1,
        evidenceType: i === 1 ? "recall" : "comprehension",
        phase: "initial",
        familyId: `gf${i}`,
        senseIds: ["rule:ch-g01-a"],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome, confidence: "knew", aided: false });
    }
  }

  it("shows lessons and checks done and right answers over every grammar item", async () => {
    const store = createMemoryStore({ now: () => new Date(NOW) });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.startLearningDay(0, [
      { id: "glesson:ch-g01-a", kind: "grammar_lesson", minutes: 6 },
      { id: "gcheck:ch-g01-b", kind: "grammar_check", minutes: 2 },
    ]);
    const plan = (await store.getCurrentPlan())!;
    await addGrammar(store, plan.id, "glesson:ch-g01-a", ["correct", "incorrect", "correct"]);
    await addGrammar(store, plan.id, "gcheck:ch-g01-b", ["correct"]);
    for (const x of plan.tasks) await store.completeTask(plan.id, x.taskId);
    await store.markDayAssessed(plan.id);
    render(<DailyReport store={store} pack={pack} seq={null} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />);
    await screen.findByText(t("report.grammar.heading"));
    expect(
      screen.getByText(
        new RegExp(`${t("report.grammar.lessons")} 1\\. ${t("report.grammar.checks")} 1\\. ${t("report.grammar.right")} 3 ${t("report.of")} 4`),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(t("report.noDetail"))).toBeNull();
  });

  it("leaves the vocabulary part of the report as it was", async () => {
    const { store, plan } = await assessedDay();
    const view = <DailyReport store={store} pack={pack} seq={1} onPractice={() => {}} onNextDay={async () => {}} onDone={() => {}} />;
    const first = render(view);
    await screen.findByText(t("report.sameDay.heading"));
    const before = first.container.innerHTML;
    first.unmount();
    await addGrammar(store, plan.id, "glesson:ch-g01-a", ["incorrect", "incorrect", "incorrect"]);
    const second = render(view);
    await screen.findByText(t("report.grammar.heading"));
    const grammarSection = screen.getByText(t("report.grammar.heading")).closest("section")!;
    grammarSection.remove();
    expect(second.container.innerHTML.replace(/_r_\d+_/g, "id")).toBe(before.replace(/_r_\d+_/g, "id"));
  });
});
