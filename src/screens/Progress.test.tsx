// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { LearningStore } from "../data/learningStore.ts";
import App from "../App.tsx";
import { Progress } from "./Progress.tsx";
import { t } from "../i18n/index.ts";
import { genCloze } from "../learning/generatedItems.ts";
import { recordAnswer } from "../learning/attempt.ts";
import { clearAssessmentSessions } from "../learning/assessmentSession.ts";
import { clearShown } from "../learning/shownSentences.ts";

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

describe("Progress", () => {
  it("is not changed by grammar rule evidence", async () => {
    const { store, plan } = await assessedDay();
    const first = render(<Progress store={store} pack={pack} />);
    await screen.findByText(`${t("progress.completedDays")}: 1`);
    const before = first.container.innerHTML;
    first.unmount();
    await addRuleEvidence(store, `${plan.id}:glesson:ch-g01-a`);
    const second = render(<Progress store={store} pack={pack} />);
    await screen.findByText(`${t("progress.completedDays")}: 1`);
    expect(second.container.innerHTML).toBe(before);
  });

  it("opens from the nav and a past day's link opens its report", async () => {
    const { store } = await assessedDay();
    window.location.hash = "#today";
    render(<App store={store} />);
    fireEvent.click(await screen.findByText(t("today.fatigue.normal")));
    fireEvent.click(await screen.findByRole("link", { name: t("nav.progress") }));
    await act(async () => {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await screen.findByRole("heading", { name: t("progress.title") });
    expect(await screen.findByText(`${t("progress.completedDays")}: 1`)).toBeTruthy();
    const link = await screen.findByRole("link", { name: new RegExp(`${t("progress.day")} 1`) });
    expect(link.getAttribute("href")).toBe("#report/1");
    fireEvent.click(link);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await screen.findByText(`${t("report.day")} 1`);
  });

  it("shows a friendly empty state with no learning days", async () => {
    const store = createMemoryStore({ now: () => new Date(NOW) });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    window.location.hash = "#progress";
    render(<App store={store} />);
    expect(await screen.findByText(t("progress.empty"))).toBeTruthy();
  });

  it("shows the spelling section with a neutral line when no pattern was found", async () => {
    const { store } = await assessedDay();
    render(<Progress store={store} pack={pack} />);
    await screen.findByText(t("progress.spelling.heading"));
    expect(screen.getByText(t("progress.spelling.none"))).toBeTruthy();
  });

  it("keeps Progress and shows a not-available line when listSpellingErrors rejects", async () => {
    const { store: good } = await assessedDay();
    const store = new Proxy(good, {
      get: (target, key) =>
        key === "listSpellingErrors" ? () => Promise.reject(new Error("down")) : (target as never)[key],
    }) as LearningStore;
    render(<Progress store={store} pack={pack} />);
    await screen.findByText(t("progress.spelling.unavailable"));
    expect(screen.getByText(`${t("progress.completedDays")}: 1`)).toBeTruthy();
  });

  it("draws the score chart with a text equivalent and no nested main", async () => {
    const { store } = await assessedDay();
    window.location.hash = "#progress";
    const { container } = render(<Progress store={store} pack={pack} />);
    await screen.findByText(`${t("progress.completedDays")}: 1`);
    const chart = screen.getByRole("img", { name: t("progress.chart.summary") });
    expect(chart.tagName.toLowerCase()).toBe("svg");
    // The per-day list carries the same numbers as text.
    expect(screen.getByText(new RegExp(`${t("progress.day")} 1: \\d+ ${t("progress.of")} \\d+`))).toBeTruthy();
    expect(container.querySelector("main")).toBeNull();
    // Long-term mastery and same-day scores sit in separate sections.
    expect(screen.getByRole("heading", { name: t("progress.longTerm.heading") })).toBeTruthy();
    expect(screen.getByRole("heading", { name: t("progress.scores") })).toBeTruthy();
  });
});
