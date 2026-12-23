// @vitest-environment jsdom
import { recordAnswer } from "../learning/attempt.ts";
import { exercisesForTask } from "../learning/taskExercises.ts";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import { StoreError, type LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { listShown, wasShown } from "../learning/shownSentences.ts";
import type { ClozeSense } from "../learning/generatedItems.ts";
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

const progress = (n: number) => t("play.set.progress").replace("{n}", String(n)).replace("{m}", "10");

/** Any question: start, answer (first option, or a typed guess), say "knew" if asked, continue. */
async function answerAny() {
  fireEvent.click(await screen.findByText(t("games.start")));
  const typed = screen.queryByLabelText(t("games.typed.label"));
  if (typed) {
    fireEvent.change(typed, { target: { value: "x" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
  } else {
    const first = screen.getAllByRole("listitem").map((li) => li.querySelector("button")).find((b) => b);
    fireEvent.click(first!);
  }
  await waitFor(() => {
    if (!screen.queryByText(t("games.confidence.knew")) && !screen.queryByText(t("games.continue"))) throw new Error("wait");
  });
  const knew = screen.queryByText(t("games.confidence.knew"));
  if (knew) fireEvent.click(knew);
  fireEvent.click(await screen.findByText(t("games.continue")));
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

  it("shows the journal eyebrow and progress, and options as 44px tiles", async () => {
    const store = await makeStore();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    expect(screen.getByText(progress(1))).toBeTruthy();
    expect(screen.getByText(t(`journal.country.${pack.countryId}`))).toBeTruthy();
    const options = screen.getAllByRole("listitem").map((li) => li.querySelector("button"));
    expect(options.length).toBeGreaterThan(1);
    for (const b of options) {
      expect(b?.className).toContain("option");
      expect(b?.textContent?.length).toBeGreaterThan(0);
    }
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
    // The task is finished when its last item is saved; the set goes on with the next question.
    await screen.findByText(t("games.continue"));
    expect(await taskStatus(store)).toBe("done");
    fireEvent.click(screen.getByText(t("games.continue")));
    await screen.findByText(progress(3));
    expect(submit).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText(t("games.exit")));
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
    await screen.findByText(progress(3));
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
    await screen.findByText(progress(3));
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
    await screen.findByText(progress(3));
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
    await screen.findByText(progress(3));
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
    await screen.findByText(progress(3));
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
    await screen.findByText(progress(2));
    const events = await store.listEvidenceEvents();
    expect(events.map((e) => [e.phase, e.evidenceType, e.itemFamilyId])).toEqual([
      ["initial", "recall", "remote-gen-recall"],
    ]);
  });

  it("asks an unrelated task before the recall of the word just shown", async () => {
    const store = await makeStore(["learn:remote", "recall:remote", "learn:despite"]);
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(progress(3));
    fireEvent.click(await screen.findByText(t("games.start")));
    // The other word's choice comes first, not the typed recall of "remote".
    expect(screen.queryByLabelText(t("games.typed.label"))).toBeNull();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(1);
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

  async function finishSet(answered: number) {
    for (let i = answered; i < 10; i++) await answerAny();
  }

  it("goes straight to the assessment after the set that finished the last task, never rendering a done message", async () => {
    const store = await withAssess([TASK]);
    const onAssessment = vi.fn();
    const onDone = vi.fn();
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes(t("play.set.done"))) seen.push("complete");
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    render(<Play store={store} pack={pack} taskId={TASK} onDone={onDone} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    expect(onAssessment).not.toHaveBeenCalled();
    await finishSet(2);
    await waitFor(() => expect(onAssessment).toHaveBeenCalledTimes(1));
    observer.disconnect();
    expect(seen).toEqual([]);
    expect(screen.queryByText(t("play.set.done"))).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(await taskStatus(store)).toBe("done");
    expect((await store.getCurrentPlan())!.tasks.find((x) => x.taskId === "assess")?.status).toBe("pending");
  });

  it("ends the set with a summary when a game is still pending before the assessment", async () => {
    const store = await withAssess([TASK, "game:tiles:aa+bb+cc"]);
    const onAssessment = vi.fn();
    const onDone = vi.fn();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={onDone} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await finishSet(2);
    await screen.findByText(t("play.set.done"));
    expect(screen.queryByText(t("games.start"))).toBeNull();
    expect(onAssessment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(t("play.backToday")));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("asks the recall of a word before the assessment can open", async () => {
    const store = await withAssess([TASK, "recall:remote"]);
    const onAssessment = vi.fn();
    render(<Play store={store} pack={pack} taskId={TASK} onDone={() => {}} onAssessment={onAssessment} />);
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(progress(3));
    // The recall is the third question; the assessment is not offered yet.
    expect(onAssessment).not.toHaveBeenCalled();
    expect((await store.getCurrentPlan())!.tasks.find((x) => x.taskId === "recall:remote")?.status).toBe("pending");
    fireEvent.click(await screen.findByText(t("games.start")));
    await screen.findByLabelText(t("games.typed.label"));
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

describe("Play game tasks", () => {
  const GAME = "game:tiles:aa+bb+cc";
  const senses: Record<string, ClozeSense> = {
    aa: { id: "aa", lemma: "cat", pos: "noun", gloss: "g-cat", example: "The cat sat on the old warm mat" },
    bb: { id: "bb", lemma: "dog", pos: "noun", gloss: "g-dog", example: "A dog ran across the wide green field" },
    cc: { id: "cc", lemma: "sun", pos: "noun", gloss: "g-sun", example: "The sun rose over the quiet hills today" },
  };
  const senseOf = (id: string) => senses[id];

  async function gameStore(taskId = GAME): Promise<LearningStore> {
    const store = createMemoryStore({ now: () => NOW });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([{ id: taskId, kind: "game", minutes: 3 }]);
    return store;
  }
  function spellTiles(lemma: string) {
    for (const ch of lemma) {
      const pool = screen.getByRole("group", { name: t("games.tiles.pool") });
      const btn = [...pool.querySelectorAll("button")].find((b) => b.textContent === ch) as HTMLElement;
      fireEvent.click(btn);
    }
    fireEvent.click(screen.getByRole("button", { name: t("games.check") }));
  }
  // The instructions show before the first item only.
  async function playTiles(lemma: string, intro = false) {
    if (intro) fireEvent.click(await screen.findByText(t("games.start")));
    await screen.findByText(t("games.tiles.pool"));
    spellTiles(lemma);
    fireEvent.click(await screen.findByText(t("games.continue")));
  }

  it("plays each item through GamePlayer, records it once under the plan-scoped task id and finishes", async () => {
    const store = await gameStore();
    const submit = vi.spyOn(store, "submitAttempt");
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={pack} taskId={GAME} senseOf={senseOf} onDone={() => {}} />);
    await playTiles("cat", true);
    expect((await store.getCurrentPlan())?.tasks[0]?.status).toBe("pending");
    await playTiles("dog");
    await playTiles("sun");
    await screen.findByText(t("play.complete"));
    const plan = (await store.getCurrentPlan())!;
    expect(plan.tasks[0]?.status).toBe("done");
    expect(submit).toHaveBeenCalledTimes(3);
    const slots = alloc.mock.calls.map((c) => c[0].taskSlotId);
    expect(new Set(slots).size).toBe(3);
    for (const s of slots) expect(s.startsWith(`${plan.id}:${GAME}|gen:game:tiles:`)).toBe(true);
    for (const [o] of alloc.mock.calls) expect(o.attemptOrdinal).toBe(1);
  });

  it("skips items already answered when the learner returns", async () => {
    const store = await gameStore();
    const first = render(<Play store={store} pack={pack} taskId={GAME} senseOf={senseOf} onDone={() => {}} />);
    await playTiles("cat", true);
    first.unmount();
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={pack} taskId={GAME} senseOf={senseOf} onDone={() => {}} />);
    await playTiles("dog");
    await playTiles("sun");
    await screen.findByText(t("play.complete"));
    expect(alloc).toHaveBeenCalledTimes(2);
    expect(alloc.mock.calls.every((c) => c[0].itemId !== "gen:game:tiles:aa")).toBe(true);
  });

  it("reads senses from the app's content lookup, not only the open packs", async () => {
    const [a, b, c] = pack.senses.filter((s) => !/\s/.test(s.lemma)).slice(0, 3);
    const id = `game:tiles:${a!.id}+${b!.id}+${c!.id}`;
    const store = await gameStore(id);
    const other = { ...pack, senses: [], exercises: [] } as unknown as typeof pack;
    render(<Play store={store} pack={other} taskId={id} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
  });

  it("shows content missing for a game with an unknown sense", async () => {
    const store = await gameStore("game:tiles:aa+bb+nope");
    render(<Play store={store} pack={pack} taskId="game:tiles:aa+bb+nope" senseOf={senseOf} onDone={() => {}} />);
    await screen.findByText(t("play.missing"));
  });

  it("records an order item's sentence so the day assessment's cloze avoids it", async () => {
    const id = "game:order:aa+bb";
    const store = await gameStore(id);
    render(<Play store={store} pack={pack} taskId={id} senseOf={senseOf} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    await screen.findByText(t("games.order.pool"));
    const plan = (await store.getCurrentPlan())!;
    const pool = screen.getByRole("group", { name: t("games.order.pool") });
    for (const w of senses.aa!.example.split(" ").slice(1, -1)) {
      const btn = [...pool.querySelectorAll("button")].find((x) => x.textContent === w);
      if (btn) fireEvent.click(btn);
    }
    fireEvent.click(screen.getByRole("button", { name: t("games.check") }));
    await screen.findByText(t("games.continue"));
    expect(wasShown(senses.aa!.example, listShown(plan.id), "cat")).toBe(true);
  });
});

describe("Play practice sets", () => {
  const remote = pack.senses.find((x) => x.id === "remote")!;

  it("keeps each clicked choice paired with its explanation across consecutive questions", async () => {
    const store = await makeStore(["learn:remote", "learn:despite", "learn:although"]);
    render(<Play store={store} pack={pack} taskId="set" onDone={() => {}} />);

    for (const exerciseId of ["ex-remote-choice", "ex-despite-choice", "ex-although-choice"]) {
      const exercise = pack.exercises.find((x) => x.id === exerciseId);
      expect(exercise?.kind).toBe("choice");
      if (!exercise || exercise.kind !== "choice") throw new Error(`missing ${exerciseId}`);
      const clickedIndex = exercise.options.length - 1;
      const explanation = pack.explanations[exerciseId]?.[clickedIndex];
      expect(explanation).toBeTruthy();

      fireEvent.click(await screen.findByText(t("games.start")));
      fireEvent.click(await screen.findByText(exercise.options[clickedIndex]!));
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      await screen.findByText(explanation!);
      fireEvent.click(screen.getByText(t("games.continue")));

      // A learn task's typed practice follows its choice before the next word.
      fireEvent.click(await screen.findByText(t("games.start")));
      fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: "x" } });
      fireEvent.click(screen.getByText(t("games.typed.submit")));
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      fireEvent.click(await screen.findByText(t("games.continue")));
    }
  });

  it("resumes at question 5 after exit, saves every answer, and ends after the 10th feedback", async () => {
    const store = await makeStore();
    const onDone = vi.fn();
    render(<Play store={store} pack={pack} taskId="set" onDone={onDone} />);
    await screen.findByText(progress(1));
    await answerChoice();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(progress(2));
    await answerTyped();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerAny();
    await answerAny();
    await screen.findByText(progress(5));
    expect(await store.listPlanAttempts((await store.getCurrentPlan())!.id)).toHaveLength(4);
    fireEvent.click(screen.getByText(t("games.exit")));
    expect(onDone).toHaveBeenCalledTimes(1);
    cleanup();

    render(<Play store={store} pack={pack} taskId="set" onDone={onDone} />);
    await screen.findByText(progress(5));
    for (let i = 5; i < 10; i++) await answerAny();
    fireEvent.click(await screen.findByText(t("games.start")));
    fireEvent.click(screen.getAllByRole("listitem").map((li) => li.querySelector("button")).find((b) => b)!);
    await waitFor(() => {
      if (!screen.queryByText(t("games.confidence.knew")) && !screen.queryByText(t("games.continue"))) throw new Error("wait");
    });
    expect(screen.getByText(progress(10))).toBeTruthy();
    const knew = screen.queryByText(t("games.confidence.knew"));
    if (knew) fireEvent.click(knew);
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.set.done"));
    expect(screen.queryByText(t("games.start"))).toBeNull();
    expect(await store.listPlanAttempts((await store.getCurrentPlan())!.id)).toHaveLength(10);
    fireEvent.click(screen.getByText(t("play.backToday")));
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it("opens the current set from an old task link", async () => {
    const store = await makeStore();
    render(<Play store={store} pack={pack} taskId="learn:remote" onDone={() => {}} />);
    await screen.findByText(progress(1));
  });

  it("brings the helper with the English word after two wrong writings, then other words, then the rewrite", async () => {
    const store = await makeStore(["learn:remote", "learn:despite", "recall:remote"]);
    render(<Play store={store} pack={pack} taskId="set" onDone={() => {}} />);
    // Planned questions: remote x2, despite x2 and the recall of remote; the typed ones are wrong.
    for (let i = 0; i < 5; i++) await answerAny();
    await screen.findByText(progress(6));
    fireEvent.click(await screen.findByText(t("games.start")));
    expect(screen.getByText(t("play.helper.prompt"))).toBeTruthy();
    expect(screen.getAllByText("remote").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("listitem").map((li) => li.querySelector("button")).find((b) => b)!);
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    for (let i = 0; i < 3; i++) await answerAny();
    await screen.findByText(progress(10));
    fireEvent.click(await screen.findByText(t("games.start")));
    await screen.findByLabelText(t("games.typed.label"));
    expect(screen.getByText(remote.gloss)).toBeTruthy();
    const planId = (await store.getCurrentPlan())!.id;
    const tags = (await store.listPlanAttempts(planId))
      .map((a) => a.taskSlotId)
      .filter((x) => x.startsWith(`${planId}:set|`))
      .map((x) => x.slice(`${planId}:set|`.length).split(":")[0]);
    expect(tags).toEqual(["helper", "filler", "filler", "filler"]);
  });

  it("asks no more writing of a word written correctly at the end of one set, in the next set and after a reload", async () => {
    const second = pack.senses[1]!;
    const PRACTICE = `spell:silent_letter:remote+${second.id}`;
    const TRANSFER = `transfer:silent_letter:remote+${second.id}`;
    const store = await makeStore(["recall:remote", PRACTICE, TRANSFER]);
    const planId = (await store.getCurrentPlan())!.id;
    const { genGlossChoice } = await import("../learning/generatedItems.ts");
    // Set 1: eight fillers, then two correct writings of "remote" at the end.
    const filler = genGlossChoice(second, pack.senses);
    for (let i = 1; i <= 8; i++) {
      await recordAnswer(store, {
        taskId: `${planId}:set`,
        itemSlot: `filler:${filler.id}`,
        attemptOrdinal: i,
        exercise: filler,
        phase: "practice",
        response: { kind: "choice", index: 0 },
        confidence: null,
        aided: false,
        operationId: crypto.randomUUID(),
      });
    }
    const typedCorrect = async (taskId: string, ex: ReturnType<typeof exercisesForTask>[number]) => {
      if (ex.exercise.kind !== "typed") throw new Error("typed expected");
      await recordAnswer(store, {
        taskId: `${planId}:${taskId}`,
        attemptOrdinal: 1,
        exercise: ex.exercise,
        phase: ex.phase,
        response: { kind: "typed", text: ex.exercise.acceptedAnswers[0]! },
        confidence: "knew",
        aided: false,
        operationId: crypto.randomUUID(),
      });
    };
    await typedCorrect("recall:remote", exercisesForTask("recall:remote", pack.exercises, [], pack.senses)[0]!);
    const practice = exercisesForTask(PRACTICE, pack.exercises, [], pack.senses);
    await typedCorrect(PRACTICE, practice[0]!);

    const alloc = vi.spyOn(store, "allocateOpportunity");
    const transferRemote = exercisesForTask(TRANSFER, pack.exercises, [], pack.senses)[0]!.exercise.id;
    async function typedAnswer() {
      fireEvent.click(await screen.findByText(t("games.start")));
      const input = await screen.findByLabelText(t("games.typed.label"));
      fireEvent.change(input, { target: { value: "anything" } });
      fireEvent.click(screen.getByText(t("games.typed.submit")));
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      fireEvent.click(await screen.findByText(t("games.continue")));
    }
    render(<Play store={store} pack={pack} taskId="set" onDone={() => {}} />);
    // The second word's practice (its rule card first), then its transfer; never the first word's.
    fireEvent.click(await screen.findByText(t("spelling.rule.continue")));
    await typedAnswer();
    await typedAnswer();
    await screen.findByText(progress(3));
    expect(alloc.mock.calls.map((c) => c[0].itemId)).not.toContain(transferRemote);
    expect(await store.getCurrentPlan().then((p) => p!.tasks.find((x) => x.taskId === TRANSFER)?.status)).toBe("done");
    cleanup();

    // After a reload the state comes from the saved answers only.
    render(<Play store={store} pack={pack} taskId="set" onDone={() => {}} />);
    await screen.findByText(progress(3));
    fireEvent.click(await screen.findByText(t("games.start")));
    expect(screen.queryByLabelText(t("games.typed.label"))).toBeNull();
    expect(alloc.mock.calls.map((c) => c[0].itemId)).not.toContain(transferRemote);
  });
});

describe("Play focus tasks", () => {
  it("plays each word's items by its current statuses", async () => {
    const wordId = pack.senses[0]!.id;
    const task = `focus:${wordId}`;
    const store = await makeStore([task]);
    const planId = (await store.getCurrentPlan())!.id;
    // Meaning known (a correct choice), spelling needing practice (a missed typed item), today.
    let n = 0;
    for (const [itemId, outcome] of [
      [`gen:gloss:${wordId}`, "correct"],
      [`gen:recall:${wordId}`, "incorrect"],
    ] as const) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `${planId}:learn:${wordId}|${itemId}`,
        attemptOrdinal: ++n,
        itemId,
        itemVersion: 1,
        evidenceType: "recall",
        phase: "initial",
        familyId: `fam-${n}`,
        senseIds: [wordId],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome, confidence: "knew", aided: false });
    }
    render(<Play store={store} pack={pack} taskId="set" onDone={vi.fn()} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    // Writing practice only: a typed item first, no meaning choice.
    expect(await screen.findByLabelText(t("games.typed.label"))).toBeTruthy();
    expect(screen.queryAllByRole("listitem").length).toBe(0);
  });
});

describe("Play grammar tasks", () => {
  const RULE = "ch-g01-a";
  const rule = {
    id: RULE,
    unitId: "ch-g01",
    stage: 1,
    title: "sample rule title",
    body: "sample rule explanation",
    examples: ["The first example sentence is here.", "The second example sentence is here."] as [string, string],
    exerciseIds: [],
  };
  const licence = { source: "test", licence: "CC0", attribution: "none" };
  const base = (n: number) => ({
    id: `${RULE}-e${n}`,
    version: 1,
    familyId: `${RULE}-f${n}`,
    senseIds: [`rule:${RULE}`],
    skill: "grammar" as const,
    licence,
  });
  const choice = (n: number) => ({
    ...base(n),
    template: "cafe" as const,
    kind: "choice" as const,
    evidenceType: "comprehension" as const,
    passage: null,
    prompt: `choice ${n}`,
    options: [`right ${n}`, `wrong ${n}`],
    correctIndex: 0,
    evidence: null,
  });
  const recall = (n: number) => ({
    ...base(n),
    template: "word_factory" as const,
    kind: "typed" as const,
    evidenceType: "recall" as const,
    prompt: `typed ${n}`,
    acceptedAnswers: ["anchor"],
  });
  const gpack = {
    ...pack,
    grammarRules: [rule],
    grammarExercises: [choice(1), choice(2), choice(3), recall(4), recall(5), choice(6)],
  };
  const LESSON = `glesson:${RULE}`;
  const CHECK = `gcheck:${RULE}`;

  async function grammarStore(taskId: string, kind: "grammar_lesson" | "grammar_check") {
    const store = createMemoryStore({ now: () => NOW });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([{ id: taskId, kind, minutes: kind === "grammar_lesson" ? 6 : 2 }]);
    return store;
  }

  async function answerItem(wrongTyped = false) {
    fireEvent.click(await screen.findByText(t("games.start")));
    const typedInput = screen.queryByLabelText(t("games.typed.label"));
    if (typedInput) {
      fireEvent.change(typedInput, { target: { value: wrongTyped ? "nope" : "anchor" } });
      fireEvent.click(screen.getByText(t("games.typed.submit")));
    } else {
      fireEvent.click(await screen.findByText(/^right \d$/));
    }
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
  }

  it("shows the rule card, then three items of three families with no hints", async () => {
    const store = await grammarStore(LESSON, "grammar_lesson");
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={gpack} taskId={LESSON} onDone={() => {}} />);
    const title = await screen.findByRole("heading", { name: rule.title });
    expect(title.getAttribute("dir")).toBe("rtl");
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === rule.body)).toBeTruthy();
    for (const example of rule.examples) {
      const el = screen.getByText(example);
      expect(el.getAttribute("lang")).toBe("en");
      expect(el.getAttribute("dir")).toBe("ltr");
    }
    expect(screen.queryByText(t("games.start"))).toBeNull();
    fireEvent.click(screen.getByText(t("play.grammar.continue")));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(await screen.findByText(t("games.start")));
      expect(screen.queryByText(t("games.hint"))).toBeNull();
      const typedInput = screen.queryByLabelText(t("games.typed.label"));
      if (typedInput) {
        fireEvent.change(typedInput, { target: { value: "anchor" } });
        fireEvent.click(screen.getByText(t("games.typed.submit")));
      } else fireEvent.click(await screen.findByText(/^right \d$/));
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      fireEvent.click(await screen.findByText(t("games.continue")));
    }
    await screen.findByText(t("play.complete"));
    const calls = alloc.mock.calls.map((c) => c[0]);
    expect(calls.map((c) => [c.phase, c.evidenceType])).toEqual([
      ["initial", "comprehension"],
      ["initial", "recall"],
      ["practice", "comprehension"],
    ]);
    expect(new Set(calls.map((c) => c.familyId)).size).toBe(3);
    for (const c of calls) expect(c.senseIds).toEqual([`rule:${RULE}`]);
    expect((await store.getCurrentPlan())?.tasks[0]?.status).toBe("done");
  });

  it("shows the correct answer and the rule title after a wrong typed answer, with no spelling error", async () => {
    const store = await grammarStore(LESSON, "grammar_lesson");
    render(<Play store={store} pack={gpack} taskId={LESSON} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("play.grammar.continue")));
    await answerItem();
    fireEvent.click(await screen.findByText(t("games.continue")));
    await answerItem(true);
    await screen.findByText(t("games.feedback.incorrect"));
    expect(screen.getByText("anchor")).toBeTruthy();
    // The rule title is in the feedback of every item.
    expect(screen.getAllByText(rule.title).length).toBe(1);
    await new Promise((r) => setTimeout(r, 10));
    expect((await store.listSpellingErrors()).recent).toEqual([]);
  });

  it("picks the same items and skips the card after a reload", async () => {
    const store = await grammarStore(LESSON, "grammar_lesson");
    const first = render(<Play store={store} pack={gpack} taskId={LESSON} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("play.grammar.continue")));
    await answerItem();
    first.unmount();
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={gpack} taskId={LESSON} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    expect(screen.queryByText(rule.title)).toBeNull();
    expect(screen.getByText(t("games.progress").replace("{n}", "1").replace("{m}", "2"))).toBeTruthy();
    expect(alloc).not.toHaveBeenCalled();
  });

  it("plays a check as one item of a family never seen, delayed, without a rule card", async () => {
    const store = await grammarStore(CHECK, "grammar_check");
    for (const [i, n] of [1, 2, 4].entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `old:${LESSON}|e${i}`,
        attemptOrdinal: 1,
        itemId: `${RULE}-e${n}`,
        itemVersion: 1,
        evidenceType: n === 4 ? "recall" : "comprehension",
        phase: "initial",
        familyId: `${RULE}-f${n}`,
        senseIds: [`rule:${RULE}`],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome: "correct", confidence: "knew", aided: false });
    }
    const alloc = vi.spyOn(store, "allocateOpportunity");
    render(<Play store={store} pack={gpack} taskId={CHECK} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    expect(screen.queryByText(rule.title)).toBeNull();
    expect(screen.queryByText(t("games.hint"))).toBeNull();
    fireEvent.change(screen.getByLabelText(t("games.typed.label")), { target: { value: "anchor" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    await screen.findByText(t("play.complete"));
    expect(alloc).toHaveBeenCalledTimes(1);
    const only = alloc.mock.calls[0]![0];
    expect(only.familyId).toBe(`${RULE}-f5`);
    expect(only.phase).toBe("delayed");
    expect(only.senseIds).toEqual([`rule:${RULE}`]);
    // Closed after an answer in this plan: a reload offers no item.
    alloc.mockClear();
    cleanup();
    render(<Play store={store} pack={gpack} taskId={CHECK} onDone={() => {}} />);
    await screen.findByText(t("play.complete"));
    expect(alloc).not.toHaveBeenCalled();
  });

  it("shows content missing for an unknown rule", async () => {
    const store = await grammarStore("glesson:ch-g01-zzz", "grammar_lesson");
    render(<Play store={store} pack={gpack} taskId="glesson:ch-g01-zzz" onDone={() => {}} />);
    await screen.findByText(t("play.missing"));
  });
});
