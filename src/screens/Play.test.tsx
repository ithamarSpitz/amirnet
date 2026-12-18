// @vitest-environment jsdom
import { recordAnswer } from "../learning/attempt.ts";
import { exercisesForTask } from "../learning/taskExercises.ts";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import { StoreError, type LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { Play } from "./Play.tsx";

afterEach(cleanup);

const pack = loadSamplePack();
const NOW = new Date("2027-01-10T10:00:00Z");
const TASK = "learn:remote";

async function makeStore(tasks = [TASK]): Promise<LearningStore> {
  const store = createMemoryStore({ now: () => NOW });
  await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
  await store.savePlan(tasks.map((id) => ({ id, kind: "unassigned_new_sense", minutes: 6 })));
  return store;
}

async function taskStatus(store: LearningStore) {
  const plan = await store.getPlan("2027-01-10");
  return plan?.tasks.find((x) => x.taskId === TASK)?.status;
}

async function answerChoice() {
  fireEvent.click(await screen.findByText(t("games.start")));
  fireEvent.click(await screen.findByText("far away and hard to reach"));
  fireEvent.click(await screen.findByText(t("games.confidence.knew")));
}

async function answerTyped() {
  fireEvent.click(await screen.findByText(t("games.start")));
  fireEvent.change(await screen.findByLabelText(t("games.typed.label")), {
    target: { value: "remote" },
  });
  fireEvent.click(screen.getByText(t("games.typed.submit")));
  fireEvent.click(await screen.findByText(t("games.confidence.knew")));
}

describe("Play", () => {
  it("shows content missing and calls no write method", async () => {
    const store = await makeStore(["learn:nope"]);
    const spies = [
      vi.spyOn(store, "allocateOpportunity"),
      vi.spyOn(store, "submitAttempt"),
      vi.spyOn(store, "completeTask"),
      vi.spyOn(store, "recordUnlock"),
    ];
    render(<Play store={store} pack={pack} taskId="learn:nope" onDone={() => {}} />);
    await screen.findByText(t("play.missing"));
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it("records two attempts and completes the task only after both are confirmed", async () => {
    const store = await makeStore();
    const submit = vi.spyOn(store, "submitAttempt");
    const onDone = vi.fn();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={onDone} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    expect(await taskStatus(store)).toBe("pending");
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(submit).toHaveBeenCalledTimes(2);
    expect(await taskStatus(store)).toBe("done");
    fireEvent.click(screen.getByText(t("play.backToday")));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("keeps the task pending and offers retry when the second submit fails", async () => {
    const store = await makeStore();
    const real = store.submitAttempt.bind(store);
    let calls = 0;
    store.submitAttempt = async (a) => {
      calls += 1;
      if (calls === 2) throw new StoreError("offline");
      return real(a);
    };
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    await screen.findByText(t("games.retry"));
    expect(await taskStatus(store)).toBe("pending");
    fireEvent.click(screen.getByText(t("games.retry")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(await taskStatus(store)).toBe("done");
  });
});

describe("Play after a reload", () => {
  it("completes a delayed check already answered today when no fresh family is left", async () => {
    const sense = pack.exercises.find((e) => e.id.length > 0)!.senseIds[0]!;
    const task = `check:${sense}`;
    const store = await makeStore([task]);
    const own = pack.exercises.filter((e) => e.senseIds.includes(sense));
    for (const ex of own) {
      const opportunityId = await store.allocateOpportunity({
        taskSlotId: `${task}|${ex.id}`,
        attemptOrdinal: 1,
        itemId: ex.id,
        itemVersion: ex.version,
        evidenceType: ex.evidenceType,
        phase: "delayed",
        familyId: ex.familyId,
        senseIds: ex.senseIds,
      });
      await store.submitAttempt({
        opportunityId,
        operationId: crypto.randomUUID(),
        outcome: "correct",
        confidence: null,
        aided: false,
      });
    }
    render(<Play store={store} pack={pack} taskId={task} onDone={() => {}} />);
    await waitFor(async () => {
      const plan = await store.getPlan("2027-01-10");
      expect(plan?.tasks.find((x) => x.taskId === task)?.status).toBe("done");
    });
    expect(screen.queryByText(t("play.missing"))).toBeNull();
  });
});

describe("Play after a reload of a learning task", () => {
  it("does not offer an exercise answered today again, and finishes with the rest", async () => {
    const store = await makeStore();
    const submit = vi.spyOn(store, "submitAttempt");
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    cleanup(); // reload before Continue
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(submit).toHaveBeenCalledTimes(2);
    expect(await taskStatus(store)).toBe("done");
  });
});

describe("Play when another tab answered first", () => {
  it("shows no feedback for the rejected answer and moves to the next exercise", async () => {
    const store = await makeStore();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    const first = exercisesForTask(TASK, pack.exercises, [])[0]!;
    const planId = (await store.getCurrentPlan())!.id;
    await recordAnswer(store, {
      taskId: `${planId}:${TASK}`,
      attemptOrdinal: 1,
      exercise: first.exercise,
      phase: "initial",
      response: { kind: "choice", index: 0 },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    await answerChoice();
    await screen.findByLabelText(t("games.typed.label")).catch(async () => {
      fireEvent.click(await screen.findByText(t("games.start")));
      await screen.findByLabelText(t("games.typed.label"));
    });
    expect(screen.queryByText(t("games.continue"))).toBeNull();
  });
});

describe("Play across learning days", () => {
  it("records separate opportunities for the same task in two learning days", async () => {
    const store = await makeStore();
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    cleanup();
    const day1 = (await store.getCurrentPlan())!;
    await store.startLearningDay(day1.seq, [{ id: TASK, kind: "unassigned_new_sense", minutes: 6 }]);
    const day2 = (await store.getCurrentPlan())!;
    expect(day2.id).not.toBe(day1.id);
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    await waitFor(() => expect(alloc).toHaveBeenCalledTimes(3));
    const slots = alloc.mock.calls.map((c) => c[0].taskSlotId);
    expect(new Set(slots).size).toBe(3);
    expect(slots.filter((x) => x.startsWith(`${day1.id}:`))).toHaveLength(2);
    expect(slots.filter((x) => x.startsWith(`${day2.id}:`))).toHaveLength(1);
    expect(await store.listPlanAttempts(day1.id)).toHaveLength(2);
    expect(await store.listPlanAttempts(day2.id)).toHaveLength(1);
  });

  it("does not offer an exercise again after a reload when its answer was a practice answer", async () => {
    const store = await makeStore();
    const plan = (await store.getCurrentPlan())!;
    const [first] = exercisesForTask(TASK, pack.exercises, []);
    const ex = first!.exercise;
    const opportunityId = await store.allocateOpportunity({
      taskSlotId: `${plan.id}:${TASK}|${ex.id}`,
      attemptOrdinal: 1,
      itemId: ex.id,
      itemVersion: ex.version,
      evidenceType: ex.evidenceType,
      phase: "practice",
      familyId: ex.familyId,
      senseIds: ex.senseIds,
    });
    await store.submitAttempt({
      opportunityId,
      operationId: crypto.randomUUID(),
      outcome: "correct",
      confidence: null,
      aided: false,
    });
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    // Only the second exercise (typed) is offered; the practiced one is skipped.
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(alloc).toHaveBeenCalledTimes(1);
    expect(alloc.mock.calls[0]![0].itemId).not.toBe(ex.id);
  });
});

describe("Play same-day recall", () => {
  const remote = pack.senses.find((x) => x.id === "remote")!;

  it("stores the immediate typed answer as practice, so only the comprehension is evidence", async () => {
    const store = await makeStore();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    const events = await store.listEvidenceEvents();
    expect(events.map((e) => e.evidenceType)).toEqual(["comprehension"]);
    expect((await store.listSeenFamilies()).length).toBe(2);
  });

  it("plays the later recall with the Hebrew gloss cue and records it as initial recall", async () => {
    const store = await makeStore(["recall:remote"]);
    render(<Play store={store} pack={pack} taskId="recall:remote" onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    const cue = await screen.findByText(remote.gloss);
    expect(cue.getAttribute("lang")).toBe("he");
    expect(cue.getAttribute("dir")).toBe("rtl");
    fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: "remote" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    const events = await store.listEvidenceEvents();
    expect(events.map((e) => [e.phase, e.evidenceType, e.itemFamilyId])).toEqual([
      ["initial", "recall", "remote-gen-recall"],
    ]);
  });

  it("offers an unrelated task first when the next recall's word was just shown", async () => {
    const store = await makeStore(["learn:remote", "recall:remote", "check:other"]);
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    const next = await screen.findByText(t("games.nextTask"));
    expect(next.getAttribute("href")).toContain("check%3Aother");
  });
});

describe("Play before the day's assessment", () => {
  async function withAssess(tasks: string[]) {
    const store = createMemoryStore({ now: () => NOW });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([
      ...tasks.map((id) => ({ id, kind: "unassigned_new_sense" as const, minutes: 6 })),
      { id: "assess", kind: "day_assessment" as const, minutes: 4 },
    ]);
    return store;
  }

  it("goes straight to the assessment after the last task, never rendering a done message", async () => {
    const store = await withAssess([TASK]);
    const onAssessment = vi.fn();
    const onDone = vi.fn();
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes(t("play.complete"))) seen.push("complete");
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    render(<Play store={store} pack={pack} taskId={TASK} onDone={onDone} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await waitFor(() => expect(onAssessment).toHaveBeenCalledTimes(1));
    observer.disconnect();
    expect(seen).toEqual([]);
    expect(screen.queryByText(t("play.complete"))).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(await taskStatus(store)).toBe("done");
    expect((await store.getCurrentPlan())!.tasks.find((x) => x.taskId === "assess")?.status).toBe("pending");
  });

  it("still shows the completion when another task is pending before the assessment", async () => {
    const store = await withAssess([TASK, "learn:despite"]);
    const onAssessment = vi.fn();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(onAssessment).not.toHaveBeenCalled();
  });

  it("never offers the assessment as the next task while a blocked recall is pending", async () => {
    const store = await withAssess([TASK, "recall:remote"]);
    const onAssessment = vi.fn();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(screen.queryByText(t("games.nextTask"))).toBeNull();
    expect(onAssessment).not.toHaveBeenCalled();
  });

  it("records the sentences it shows for the learning day", async () => {
    const store = await withAssess([TASK]);
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    const { listShown } = await import("../learning/shownSentences.ts");
    const plan = (await store.getCurrentPlan())!;
    await waitFor(() => expect(listShown(plan.id).some((x) => x.includes("What does remote mean here?"))).toBe(true));
  });
});

describe("Play spelling notes", () => {
  const RECALL = "recall:remote";
  const base = {
    senseId: "s",
    localDay: "2027-01-01",
    source: "study" as const,
    aided: false,
    categories: ["silent_letter"],
    typo: false,
  };

  async function setupStore(rowCount: number, task = RECALL) {
    const store = await makeStore([task]);
    const plan = (await store.getCurrentPlan())!;
    const ids = ["old-plan", plan.id];
    const recent = Array.from({ length: rowCount }, (_, i) => ({
      ...base,
      opportunityId: `o${i}`,
      senseId: `s${i % 2}`,
      planId: ids[i % 2]!,
    }));
    store.listSpellingErrors = async () => ({ recent, counts: [] });
    const realDays = store.listLearningDays.bind(store);
    store.listLearningDays = async () => [
      { seq: 1, id: "old-plan", localDay: "2027-01-01", createdAt: NOW, assessedAt: null, pending: 0, done: 0 },
      ...(await realDays()).map((d) => ({ ...d, seq: 2 })),
    ];
    const realAttempts = store.listPlanAttempts.bind(store);
    store.listPlanAttempts = async (id) => (id === "old-plan" ? [] : realAttempts(id));
    return store;
  }

  async function answerWrong(task: string) {
    fireEvent.click(await screen.findByText(t("games.start")));
    fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: "remot" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    await screen.findByText(t("games.feedback.incorrect"));
    expect(task).toBeTruthy();
  }

  const rule = () => t("spelling.rule.silent_letter.short");

  it("shows the short rule for a supported category", async () => {
    const store = await setupStore(3);
    render(<Play store={store} pack={pack} taskId={RECALL} onDone={() => {}} />);
    await waitFor(() => expect(store.listSpellingErrors).toBeDefined());
    await new Promise((r) => setTimeout(r, 20));
    await answerWrong(RECALL);
    expect(screen.getByText(new RegExp(rule().slice(0, 12)))).toBeTruthy();
  });

  it("shows no rule for a merely possible category", async () => {
    const store = await setupStore(1);
    render(<Play store={store} pack={pack} taskId={RECALL} onDone={() => {}} />);
    await new Promise((r) => setTimeout(r, 20));
    await answerWrong(RECALL);
    expect(screen.queryByText(new RegExp(rule().slice(0, 12)))).toBeNull();
  });

  it("shows no rule note in a transfer task", async () => {
    const task = `transfer:silent_letter:remote+${pack.senses[1]!.id}`;
    const store = await setupStore(3, task);
    render(<Play store={store} pack={pack} taskId={task} onDone={() => {}} />);
    await new Promise((r) => setTimeout(r, 20));
    await answerWrong(task);
    expect(screen.queryByText(new RegExp(rule().slice(0, 12)))).toBeNull();
  });

  it("leaves the task playable, without a note, when a spelling read fails", async () => {
    const store = await setupStore(3);
    store.listSpellingErrors = async () => {
      throw new StoreError("offline");
    };
    render(<Play store={store} pack={pack} taskId={RECALL} onDone={() => {}} />);
    await new Promise((r) => setTimeout(r, 20));
    await answerWrong(RECALL);
    expect(screen.queryByText(new RegExp(rule().slice(0, 12)))).toBeNull();
  });
});

describe("Play spelling tasks", () => {
  const second = pack.senses[1]!;
  const PRACTICE = `spell:silent_letter:remote+${second.id}`;
  const TRANSFER = `transfer:silent_letter:remote+${second.id}`;
  const title = () => t("spelling.rule.silent_letter.title");
  const short = () => t("spelling.rule.silent_letter.short");

  async function typeWrong() {
    fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: "remot" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    await screen.findByText(t("games.feedback.incorrect"));
  }

  it("shows the rule card before the practice items", async () => {
    const store = await makeStore([PRACTICE]);
    render(<Play store={store} pack={pack} taskId={PRACTICE} onDone={() => {}} />);
    await screen.findByText(title());
    expect(screen.getByText(t("spelling.rule.silent_letter.body"))).toBeTruthy();
    expect(screen.queryByText(t("games.start"))).toBeNull();
    fireEvent.click(screen.getByText(t("spelling.rule.continue")));
    fireEvent.click(await screen.findByText(t("games.start")));
    expect(await screen.findByText(t("games.hint"))).toBeTruthy();
    expect(screen.queryByText(title())).toBeNull();
  });

  it("shows the correct spelling and the short rule after a wrong practice answer", async () => {
    const store = await makeStore([PRACTICE]);
    render(<Play store={store} pack={pack} taskId={PRACTICE} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("spelling.rule.continue")));
    fireEvent.click(await screen.findByText(t("games.start")));
    await typeWrong();
    expect(screen.getByText("remote")).toBeTruthy();
    expect(screen.getByText(short())).toBeTruthy();
  });

  it("never shows the rule card, a hint or the rule in a transfer task", async () => {
    const store = await makeStore([TRANSFER]);
    render(<Play store={store} pack={pack} taskId={TRANSFER} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    await screen.findByLabelText(t("games.typed.label"));
    expect(screen.queryByText(title())).toBeNull();
    expect(screen.queryByText(t("games.hint"))).toBeNull();
    await typeWrong();
    expect(screen.getByText("remote")).toBeTruthy();
    expect(screen.queryByText(short())).toBeNull();
    expect(screen.queryByText(new RegExp(short().slice(0, 12)))).toBeNull();
  });
});
