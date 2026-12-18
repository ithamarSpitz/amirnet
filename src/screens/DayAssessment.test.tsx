// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { recordAnswer } from "../learning/attempt.ts";
import { clearAssessmentSessions, readSession, sessionKey } from "../learning/assessmentSession.ts";
import { clearShown } from "../learning/shownSentences.ts";
import { DayAssessment } from "./DayAssessment.tsx";

const pack = loadSamplePack();
const gloss = (id: string) => pack.senses.find((s) => s.id === id)!.gloss;
const NOW = new Date("2027-01-10T10:00:00Z");
const HOUR = 3_600_000;

beforeEach(() => {
  localStorage.clear();
  clearAssessmentSessions();
  clearShown();
});
afterEach(cleanup);

async function setup(clock: { now: Date } = { now: NOW }) {
  const store = createMemoryStore({ now: () => new Date(clock.now) });
  await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
  await store.startLearningDay(0, [
    { id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 },
    { id: "learn:despite", kind: "unassigned_new_sense", minutes: 6 },
    { id: "recall:remote", kind: "same_day_recall", minutes: 2 },
    { id: "recall:despite", kind: "same_day_recall", minutes: 2 },
    { id: "assess", kind: "day_assessment", minutes: 4 },
  ]);
  const plan = (await store.getCurrentPlan())!;
  for (const x of plan.tasks) if (x.taskId !== "assess") await store.completeTask(plan.id, x.taskId);
  return { store, plan };
}

const start = async () => fireEvent.click(await screen.findByText(t("games.start")));
const knew = async () => fireEvent.click(await screen.findByText(t("games.confidence.knew")));
const next = async () => fireEvent.click(await screen.findByText(t("games.continue")));

async function typed(text: string) {
  await start();
  fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: text } });
  fireEvent.click(screen.getByText(t("games.typed.submit")));
  await knew();
  await next();
}

async function choose(lemma: string) {
  await start();
  fireEvent.click(await screen.findByRole("button", { name: lemma }));
  await knew();
  await next();
}

async function match(ids: string[]) {
  await start();
  for (const id of ids) {
    const word = pack.senses.find((s) => s.id === id)!.lemma;
    fireEvent.click(await screen.findByRole("button", { name: word }));
    fireEvent.click(screen.getByRole("button", { name: gloss(id) }));
  }
  await knew();
  await next();
}

function ui(store: LearningStore, extra: Partial<Parameters<typeof DayAssessment>[0]> = {}) {
  return <DayAssessment store={store} pack={pack} onDone={() => {}} {...extra} />;
}

async function answerAll() {
  await typed("remote");
  await typed("despite");
  await choose("remote");
  await choose("despite");
  await match(["remote", "despite"]);
}

describe("DayAssessment", () => {
  it("asks fresh generated questions, records them as practice and completes the day once", async () => {
    const { store, plan } = await setup();
    const marked = vi.spyOn(store, "markDayAssessed");
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(ui(store));
    await start();
    expect((await screen.findAllByText(/_____/))[0]).toBeTruthy();
    fireEvent.click(screen.getByText(t("games.exit")));
    cleanup();
    render(ui(store));
    expect(screen.queryByText(t("assessment.complete"))).toBeNull();
    await answerAll();
    await screen.findByText(t("assessment.complete"));
    expect(screen.getByText(`${t("assessment.score")} 5 ${t("assessment.of")} 5`)).toBeTruthy();
    expect(marked).toHaveBeenCalledTimes(1);
    expect(marked).toHaveBeenCalledWith(plan.id);
    const done = (await store.getCurrentPlan())!;
    expect(done.assessedAt).not.toBeNull();
    expect(done.tasks.find((x) => x.taskId === "assess")?.status).toBe("done");
    expect(alloc).toHaveBeenCalledTimes(5);
    for (const [o] of alloc.mock.calls) {
      expect(o.phase).toBe("practice");
      expect(o.taskSlotId.startsWith(`${plan.id}:assess|gen:`)).toBe(true);
      expect(o.familyId).toMatch(/-gen-(cloze|gloss|match)$/);
    }
  });

  it("shows the progress as item n of m", async () => {
    const { store } = await setup();
    render(ui(store));
    await start();
    expect(await screen.findByText(`1 ${t("assessment.of")} 5`)).toBeTruthy();
  });

  it("is not complete before the last answer: the day stays unassessed", async () => {
    const { store } = await setup();
    const marked = vi.spyOn(store, "markDayAssessed");
    render(ui(store));
    await typed("remote");
    expect(marked).not.toHaveBeenCalled();
    expect((await store.getCurrentPlan())!.assessedAt).toBeNull();
  });

  it("resumes at the third question after navigating away and back", async () => {
    const { store } = await setup();
    const submit = vi.spyOn(store, "submitAttempt");
    const view = render(ui(store));
    await typed("remote");
    await typed("despite");
    expect(submit).toHaveBeenCalledTimes(2);
    view.unmount();
    render(ui(store));
    await start();
    // The third question is the gloss choice for the first word.
    expect(await screen.findByText(t("assessment.gloss.prompt"))).toBeTruthy();
    expect(screen.getByText(gloss("remote"))).toBeTruthy();
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("resumes after midnight with the same questions", async () => {
    const clock = { now: NOW };
    const { store } = await setup(clock);
    const view = render(ui(store));
    await typed("remote");
    view.unmount();
    clock.now = new Date(NOW.getTime() + 20 * HOUR);
    render(ui(store));
    await start();
    expect((await screen.findAllByText(/_____/))[0]).toBeTruthy();
    expect(screen.queryByText(t("assessment.complete"))).toBeNull();
  });

  it("keeps the questions as first built even when more sentences were shown since", async () => {
    const { store } = await setup();
    const view = render(ui(store));
    await typed("remote");
    view.unmount();
    const { recordShown } = await import("../learning/shownSentences.ts");
    recordShown((await store.getCurrentPlan())!.id, [pack.senses.find((s) => s.id === "despite")!.example]);
    render(ui(store));
    await start();
    expect((await screen.findAllByText(/_____ the rain/))[0]).toBeTruthy();
  });

  it("retries marking the day after a failed finish without asking again", async () => {
    const { store } = await setup();
    const real = store.markDayAssessed.bind(store);
    let fail = true;
    store.markDayAssessed = async (id) => {
      if (fail) throw new Error("down");
      return real(id);
    };
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(ui(store));
    await answerAll();
    await screen.findByText(t("assessment.error"));
    fail = false;
    fireEvent.click(screen.getByText(t("assessment.retry")));
    await screen.findByText(t("assessment.complete"));
    expect((await store.getCurrentPlan())!.assessedAt).not.toBeNull();
    expect(alloc).toHaveBeenCalledTimes(5);
  });

  it("shows the country unlock recorded during the learning day", async () => {
    const { store, plan } = await setup();
    await recordAnswer(store, {
      taskId: `${plan.id}:learn:remote`,
      attemptOrdinal: 1,
      exercise: pack.exercises.find((e) => e.id === "ex-remote-choice")!,
      phase: "initial",
      response: { kind: "choice", index: 0 },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    await store.recordUnlock("switzerland");
    render(ui(store));
    await answerAll();
    await screen.findByText(t("assessment.complete"));
    expect(screen.getByText(t("play.unlocked"))).toBeTruthy();
  });

  it("shows no unlock message for an unlock from an earlier learning day", async () => {
    const clock = { now: NOW };
    const { store, plan } = await setup(clock);
    await store.recordUnlock("switzerland");
    clock.now = new Date(NOW.getTime() + HOUR);
    await recordAnswer(store, {
      taskId: `${plan.id}:learn:remote`,
      attemptOrdinal: 1,
      exercise: pack.exercises.find((e) => e.id === "ex-remote-choice")!,
      phase: "initial",
      response: { kind: "choice", index: 0 },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    render(ui(store));
    await answerAll();
    await screen.findByText(t("assessment.complete"));
    expect(screen.queryByText(t("play.unlocked"))).toBeNull();
  });

  it("offers the temporary next-learning-day button after the assessment", async () => {
    const { store } = await setup();
    const onNextDay = vi.fn(async () => {});
    render(ui(store, { onNextDay }));
    await answerAll();
    fireEvent.click(await screen.findByText(t("today.nextDay")));
    await waitFor(() => expect(onNextDay).toHaveBeenCalledTimes(1));
  });

  it("builds nothing and never finishes the day while a study task is still pending", async () => {
    const store = createMemoryStore({ now: () => NOW });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.startLearningDay(0, [
      { id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 },
      { id: "learn:despite", kind: "unassigned_new_sense", minutes: 6 },
      { id: "assess", kind: "day_assessment", minutes: 4 },
    ]);
    const plan = (await store.getCurrentPlan())!;
    await store.completeTask(plan.id, "learn:remote");
    const marked = vi.spyOn(store, "markDayAssessed");
    const completed = vi.spyOn(store, "completeTask");
    const onDone = vi.fn();
    // Reached directly (#assessment) with learn:despite still pending.
    const view = render(ui(store, { onDone }));
    await screen.findByText(t("assessment.early"));
    expect(screen.queryByText(t("games.start"))).toBeNull();
    expect(screen.queryByText(t("assessment.complete"))).toBeNull();
    expect(readSession(sessionKey("account", `day:${plan.id}`, plan.localDay))).toBeNull();
    expect(marked).not.toHaveBeenCalled();
    expect(completed).not.toHaveBeenCalled();
    const after = (await store.getCurrentPlan())!;
    expect(after.assessedAt).toBeNull();
    expect(after.tasks.find((x) => x.taskId === "assess")?.status).toBe("pending");
    fireEvent.click(screen.getByText(t("assessment.backToday")));
    expect(onDone).toHaveBeenCalledTimes(1);
    view.unmount();

    // Once the last study task is done, the assessment opens as usual.
    await store.completeTask(plan.id, "learn:despite");
    render(ui(store));
    await start();
    expect((await screen.findAllByText(/_____/))[0]).toBeTruthy();
    expect(readSession(sessionKey("account", `day:${plan.id}`, plan.localDay))).not.toBeNull();
  });

  it("says so when the learning day has no assessment", async () => {
    const store = createMemoryStore({ now: () => NOW });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([{ id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 }]);
    render(ui(store));
    await screen.findByText(t("assessment.missing"));
  });
});
