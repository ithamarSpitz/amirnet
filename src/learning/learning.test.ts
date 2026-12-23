import { describe, expect, it, vi } from "vitest";
import type { Exercise } from "../content/exercise";
import { createMemoryStore } from "../data/memoryStore";
import { StoreError, type LearningStore, type SpellingErrorRow } from "../data/learningStore";
import { finishTask, recordAnswer } from "./attempt";
import { focusStatusesFor, planSkillPractice, planToday, startNextLearningDay, studiedSenseIds, wordStatuses } from "./planToday";
import { evaluateSense } from "../core/mastery";
import { exercisesForTask, type TaskExercise } from "./taskExercises";
import { completedPracticeTaskIds, plannedPracticeQuestions } from "./practiceSet";
import type { GrammarRule } from "../content/grammar";
import type { GrammarSource } from "./grammarTasks";

const HOUR = 3_600_000;
const licence = { source: "test", licence: "CC0", attribution: "none" };

function typed(id: string, familyId: string, senseId: string, evidenceType: "recall" | "comprehension"): Exercise {
  return {
    id,
    version: 1,
    familyId,
    senseIds: [senseId],
    evidenceType,
    skill: "vocabulary",
    template: "suitcase",
    licence,
    kind: "typed",
    prompt: "p",
    acceptedAnswers: ["right"],
  };
}

function setup() {
  let t = new Date("2026-12-10T08:00:00Z").getTime();
  const store = createMemoryStore({ now: () => new Date(t) });
  return { store, advance: (ms: number) => (t += ms) };
}

const senses = ["s1", "s2", "s3"];
const bank: Exercise[] = [
  typed("c1", "fam-c", "s1", "comprehension"),
  typed("r1", "fam-r", "s1", "recall"),
  typed("r1b", "fam-r2", "s1", "recall"),
];

const genSenses = ["s1", "s2", "s3"].map((id) => ({ id, lemma: "right", pos: "noun", gloss: "g" }));

/** Answer a task's exercises, each in the phase the task gives it. */
async function answerAll(store: LearningStore, taskId: string, list: TaskExercise[]) {
  let n = 1;
  for (const { exercise: ex, phase } of list) {
    await recordAnswer(store, {
      taskId,
      attemptOrdinal: n++,
      exercise: ex,
      phase,
      response: { kind: "typed", text: "right" },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
  }
}

/** Learn a word and give its later same-day recall, so it has initial evidence. */
async function learnWithRecall(store: LearningStore, planId: string, senseId: string) {
  await answerAll(store, `${planId}:learn:${senseId}`, exercisesForTask(`learn:${senseId}`, bank, []));
  await answerAll(store, `${planId}:recall:${senseId}`, exercisesForTask(`recall:${senseId}`, bank, [], genSenses));
}

describe("planToday", () => {
  it("plans learn tasks once per day", async () => {
    const { store } = setup();
    const a = await planToday(store, senses);
    expect(a.tasks.map((x) => x.taskId)).toEqual([
      "learn:s1",
      "learn:s2",
      "learn:s3",
      "recall:s1",
      "recall:s2",
      "recall:s3",
      "assess",
    ]);
    const b = await planToday(store, senses);
    expect(b).toEqual(a);
  });

  it("keeps an unfinished task first and adds no new learn task", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, senses);
    await finishTask(store, a.id, "learn:s2");
    advance(24 * HOUR);
    const b = await planToday(store, senses);
    expect(b.id).not.toBe(a.id);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["learn:s1", "learn:s3", "recall:s1", "recall:s3", "assess"]);
    expect(b.tasks.filter((x) => x.kind !== "same_day_recall" && x.kind !== "day_assessment").every((x) => x.kind === "prior_learner_action")).toBe(true);
  });

  it("plans a check after initial evidence and 25 hours", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"]);
    await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "recall:s1");
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    advance(25 * HOUR);
    const b = await planToday(store, ["s1"]);
    expect(b.tasks.map((x) => [x.taskId, x.kind])).toEqual([
      ["check:s1", "matured_assigned_check"],
      ["assess", "day_assessment"],
    ]);
    const check = exercisesForTask("check:s1", bank, await store.listSeenFamilies());
    expect(check).toHaveLength(1);
    expect(check[0]?.phase).toBe("delayed");
    expect(check[0]?.exercise.familyId).toBe("fam-r2");
  });
});

describe("planToday with a playable rule", () => {
  const playable = (taskId: string, seen: Parameters<typeof exercisesForTask>[2]) =>
    exercisesForTask(taskId, bank, seen).length > 0;

  it("does not plan a check with no unseen exercise, nor carry one forward", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"], playable);
    await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "recall:s1");
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    advance(25 * HOUR);
    const b = await planToday(store, ["s1"], playable);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["check:s1", "assess"]);
    // The last unseen family is answered with a hint (mastery ignores it): the check stays
    // due, but nothing unseen is left, so tomorrow neither carries nor plans it.
    const check = exercisesForTask("check:s1", bank, await store.listSeenFamilies());
    await recordAnswer(store, {
      taskId: "check:s1",
      attemptOrdinal: 1,
      exercise: check[0]!.exercise,
      phase: "delayed",
      response: { kind: "typed", text: "right" },
      confidence: "knew",
      aided: true,
      operationId: crypto.randomUUID(),
    });
    advance(24 * HOUR);
    const c = await planToday(store, ["s1"], playable);
    expect(c.tasks.map((x) => x.taskId)).toEqual([]);
  });
});

describe("exercisesForTask", () => {
  it("gives comprehension then recall in different families", () => {
    const r = exercisesForTask("learn:s1", bank, []);
    expect(r.map((x) => x.exercise.id)).toEqual(["c1", "r1"]);
    expect(r.map((x) => x.phase)).toEqual(["initial", "practice"]);
  });
  it("returns [] for unknown ids", () => {
    expect(exercisesForTask("nope", bank, [])).toEqual([]);
    expect(exercisesForTask("learn:zz", bank, [])).toEqual([]);
  });
});

describe("shared exercises in one plan", () => {
  it("asks each exercise once, completes both learn tasks, and records both senses", async () => {
    const { store } = setup();
    const sharedSenses = ["shared-a", "shared-b"];
    const sharedBank = [
      { ...typed("shared-c", "shared-fc", sharedSenses[0]!, "comprehension"), senseIds: sharedSenses },
      { ...typed("shared-r", "shared-fr", sharedSenses[0]!, "recall"), senseIds: sharedSenses },
    ];
    const plan = await planToday(store, sharedSenses);
    const taskItems = sharedSenses.map((senseId) => ({
      taskId: `learn:${senseId}`,
      items: exercisesForTask(`learn:${senseId}`, sharedBank, []),
    }));

    const questions = plannedPracticeQuestions(taskItems);
    expect(questions.map((q) => q.exercise.id)).toEqual(["shared-c", "shared-r"]);
    expect(questions.every((q) => q.taskIds?.length === 2)).toBe(true);

    for (const q of questions) {
      await answerAll(store, `${plan.id}:${q.taskId}`, [{ exercise: q.exercise, phase: q.phase }]);
    }
    const completed = completedPracticeTaskIds(
      taskItems.map((task) => task.taskId),
      questions,
      new Set(questions),
    );
    for (const taskId of completed) await finishTask(store, plan.id, taskId);

    const after = await store.getCurrentPlan();
    expect(after?.tasks.filter((task) => task.taskId.startsWith("learn:")).map((task) => task.status)).toEqual([
      "done",
      "done",
    ]);
    expect([...new Set((await store.listEvidenceEvents()).map((event) => event.senseId))].sort()).toEqual(sharedSenses);
  });
});

describe("recordAnswer", () => {
  it("grades a wrong answer with the store time", async () => {
    const { store } = setup();
    const r = await recordAnswer(store, {
      taskId: "learn:s1",
      attemptOrdinal: 1,
      exercise: bank[1]!,
      phase: "initial",
      response: { kind: "typed", text: "wrong" },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    expect(r.outcome).toBe("incorrect");
    expect(r.submittedAt).toEqual(await store.serverNow());
  });

  it("records a set item under its own slot, with a new ordinal for a repeat", async () => {
    const { store } = setup();
    const plan = { id: "plan1" };
    const alloc = vi.spyOn(store, "allocateOpportunity");
    for (const attemptOrdinal of [1, 2]) {
      await recordAnswer(store, {
        taskId: `${plan.id}:set`,
        itemSlot: `rewrite:${bank[1]!.id}`,
        attemptOrdinal,
        exercise: bank[1]!,
        phase: "practice",
        response: { kind: "typed", text: "wrong" },
        confidence: null,
        aided: false,
        operationId: crypto.randomUUID(),
      });
    }
    const slots = alloc.mock.calls.map((c) => c[0].taskSlotId);
    expect(slots).toEqual([`${plan.id}:set|rewrite:${bank[1]!.id}`, `${plan.id}:set|rewrite:${bank[1]!.id}`]);
    expect(alloc.mock.calls.map((c) => c[0].attemptOrdinal)).toEqual([1, 2]);
  });

  it("rejects offline and a retry records exactly one attempt", async () => {
    const { store } = setup();
    let offline = true;
    const flaky: LearningStore = {
      ...store,
      submitAttempt: (a) =>
        offline ? Promise.reject(new StoreError("offline")) : store.submitAttempt(a),
    };
    const input = {
      taskId: "learn:s1",
      attemptOrdinal: 1,
      exercise: bank[1]!,
      phase: "initial" as const,
      response: { kind: "typed" as const, text: "right" },
      confidence: "knew" as const,
      aided: false,
      operationId: crypto.randomUUID(),
    };
    await expect(recordAnswer(flaky, input)).rejects.toMatchObject({ code: "offline" });
    offline = false;
    const first = await recordAnswer(flaky, input);
    const again = await recordAnswer(flaky, input);
    expect(again).toEqual(first);
    expect((await store.listEvidenceEvents()).length).toBe(1);
  });

  it("a retry after the local day changes reuses the first opportunity", async () => {
    const { store, advance } = setup();
    let lose = true;
    const lossy: LearningStore = {
      ...store,
      submitAttempt: async (a) => {
        const r = await store.submitAttempt(a);
        if (lose) throw new StoreError("offline");
        return r;
      },
    };
    const input = {
      taskId: "learn:s1",
      attemptOrdinal: 1,
      exercise: bank[1]!,
      phase: "initial" as const,
      response: { kind: "typed" as const, text: "right" },
      confidence: "knew" as const,
      aided: false,
      operationId: crypto.randomUUID(),
    };
    await expect(recordAnswer(lossy, input)).rejects.toMatchObject({ code: "offline" });
    lose = false;
    advance(24 * HOUR);
    const again = await recordAnswer(lossy, input);
    expect(again.outcome).toBe("correct");
    expect((await store.listEvidenceEvents()).length).toBe(1);
  });
});

describe("planToday carry-over order", () => {
  it("keeps stored positions even when the store returns tasks unsorted", async () => {
    const { store, advance } = setup();
    const first = await planToday(store, senses);
    advance(24 * HOUR);
    const shuffled: LearningStore = {
      ...store,
      getPlan: async (day) => {
        const p = await store.getPlan(day);
        return p && p.id === first.id ? { ...p, tasks: [...p.tasks].reverse() } : p;
      },
    };
    const next = await planToday(shuffled, senses);
    expect(next.tasks.map((t) => t.taskId)).toEqual([
      "learn:s1",
      "learn:s2",
      "learn:s3",
      "recall:s1",
      "recall:s2",
      "recall:s3",
      "assess",
    ]);
  });
});

describe("learning days", () => {
  it("refuses to start the next learning day while a task is pending", async () => {
    const { store } = setup();
    const a = await planToday(store, senses);
    await finishTask(store, a.id, "learn:s1");
    await expect(startNextLearningDay(store, senses)).rejects.toMatchObject({ code: "out_of_order" });
    expect((await store.getCurrentPlan())?.seq).toBe(1);
  });

  it("refuses the next learning day until the assessment is marked", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    for (const x of a.tasks) await finishTask(store, a.id, x.taskId);
    expect((await store.getCurrentPlan())?.assessedAt).toBeNull();
    await expect(startNextLearningDay(store, ["s1"])).rejects.toMatchObject({ code: "out_of_order" });
    await store.markDayAssessed(a.id);
    expect((await startNextLearningDay(store, ["s1"])).seq).toBe(2);
  });

  it("starts day 2 on the same date with only checks due by real time", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1", "s2"]);
    expect(a.seq).toBe(1);
        await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "learn:s2");
    await finishTask(store, a.id, "recall:s1");
    await finishTask(store, a.id, "recall:s2");
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    advance(HOUR);
    const b = await startNextLearningDay(store, ["s1", "s2"]);
    expect(b.seq).toBe(2);
    expect(b.localDay).toBe(a.localDay);
    expect(b.id).not.toBe(a.id);
    // s1 was learned an hour ago: no check yet, and s2 is already learned or planned.
    expect(b.tasks.map((x) => x.taskId)).not.toContain("check:s1");
    // planCurrent keeps day 2 for the rest of the date.
    expect((await planToday(store, ["s1", "s2"])).id).toBe(b.id);
    // Real time later, the check is due in the unfinished day 2 carried forward.
    advance(25 * HOUR);
    const c = await planToday(store, ["s1", "s2"]);
    expect(c.seq).toBe(3);
    expect(c.tasks.map((x) => x.taskId)).toContain("check:s1");
  });

  it("limits new material in the next day to the senses it is given", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "recall:s1");
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    const b = await startNextLearningDay(store, ["s1", "s2"]);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["learn:s2", "recall:s2", "assess"]);
  });

  it("starts the next day automatically on a new date when the current one is finished", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"]);
    await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "recall:s1");
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    advance(24 * HOUR);
    const b = await planToday(store, ["s1", "s2"]);
    expect(b.seq).toBe(2);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["check:s1", "learn:s2", "recall:s2", "assess"]);
  });

  it("keeps a day with an open assessment current after midnight", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"]);
    await learnWithRecall(store, a.id, "s1");
    await finishTask(store, a.id, "learn:s1");
    await finishTask(store, a.id, "recall:s1");
    advance(24 * HOUR);
    const b = await planToday(store, ["s1", "s2"]);
    expect(b.id).toBe(a.id);
    expect((await store.getCurrentPlan())?.seq).toBe(1);
    await finishTask(store, a.id, "assess");
    await store.markDayAssessed(a.id);
    const c = await planToday(store, ["s1", "s2"]);
    expect(c.seq).toBe(2);
  });

  it("never carries same-day recall or assessment tasks", async () => {
    const { store, advance } = setup();
    await store.startLearningDay(0, [
      { id: "learn:s1", kind: "unassigned_new_sense", minutes: 6 },
      { id: "recall:1", kind: "same_day_recall", minutes: 2 },
      { id: "assess", kind: "day_assessment", minutes: 5 },
    ]);
    advance(24 * HOUR);
    const b = await planToday(store, ["s1"]);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["learn:s1", "recall:s1", "assess"]);
  });
});

describe("same-day recall evidence", () => {
  const evaluate = async (store: LearningStore) =>
    evaluateSense((await store.listEvidenceEvents()).filter((e) => e.senseId === "s1"), await store.serverNow());

  it("stores the immediate typed answer as practice and the later recall as initial", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    await answerAll(store, `${a.id}:learn:s1`, exercisesForTask("learn:s1", bank, []));
    const events = await store.listEvidenceEvents();
    expect(events.map((e) => [e.itemFamilyId, e.phase])).toEqual([["fam-c", "initial"]]);
    expect(await store.listSeenFamilies()).toContainEqual({ senseId: "s1", familyId: "fam-r" });
    await answerAll(store, `${a.id}:recall:s1`, exercisesForTask("recall:s1", bank, [], genSenses));
    const after = await store.listEvidenceEvents();
    expect(after.map((e) => [e.itemFamilyId, e.phase])).toEqual([
      ["fam-c", "initial"],
      ["s1-gen-recall", "initial"],
    ]);
  });

  it("does not reach initial evidence from the immediate recall alone", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    // Only the typed recall, answered right after the word was shown.
    const typedOnly = exercisesForTask("learn:s1", bank, []).filter((x) => x.exercise.evidenceType === "recall");
    await answerAll(store, `${a.id}:learn:s1`, typedOnly);
    expect((await evaluate(store)).state).toBe("unseen");
  });

  it("reaches initial evidence with a correct unaided later recall", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    await learnWithRecall(store, a.id, "s1");
    expect((await evaluate(store)).state).not.toBe("unseen");
    expect((await evaluate(store)).state).toBe("initial_evidence");
  });

  it("an aided later recall gives no initial recall evidence", async () => {
    const { store } = setup();
    const a = await planToday(store, ["s1"]);
    await answerAll(store, `${a.id}:learn:s1`, exercisesForTask("learn:s1", bank, []).slice(1));
    const [recall] = exercisesForTask("recall:s1", bank, [], genSenses);
    await recordAnswer(store, {
      taskId: `${a.id}:recall:s1`,
      attemptOrdinal: 1,
      exercise: recall!.exercise,
      phase: "initial",
      response: { kind: "typed", text: "right" },
      confidence: "knew",
      aided: true,
      operationId: crypto.randomUUID(),
    });
    expect((await evaluate(store)).state).not.toBe("initial_evidence");
  });
});

describe("recordAnswer spelling errors", () => {
  const SECRET = "recieve";
  const recall = { ...typed("sp-r", "fam-sp", "s1", "recall"), acceptedAnswers: ["receive"] } as Exercise & {
    kind: "typed";
  };

  function fakeStore(over: Partial<Record<string, unknown>> = {}) {
    const calls = { record: [] as unknown[][] };
    const store = {
      allocateOpportunity: async () => "opp-1",
      submitAttempt: async () => ({ id: "a1", submittedAt: new Date(0) }),
      recordSpellingError: async (...args: unknown[]) => {
        calls.record.push(args);
      },
      ...over,
    } as unknown as LearningStore;
    return { store, calls };
  }

  const flush = () => new Promise<void>((r) => setTimeout(r, 0));

  function answer(store: LearningStore, over: Partial<Parameters<typeof recordAnswer>[1]> = {}) {
    return recordAnswer(store, {
      taskId: "plan-1:recall:s1",
      attemptOrdinal: 1,
      exercise: recall,
      phase: "initial",
      response: { kind: "typed", text: SECRET },
      confidence: null,
      aided: false,
      operationId: crypto.randomUUID(),
      ...over,
    });
  }

  it("records the categories of a wrong typed recall answer once, with the opportunity id", async () => {
    const { store, calls } = fakeStore();
    const r = await answer(store);
    await flush();
    expect(r.outcome).toBe("incorrect");
    expect(calls.record).toEqual([[{ opportunityId: "opp-1", categories: ["ie_ei"], typo: false }]]);
  });

  it("records no spelling error for a wrong typed grammar answer", async () => {
    const { store, calls } = fakeStore();
    const rule = { ...recall, id: "g-r", familyId: "fam-g", senseIds: ["rule:ch-g01-a"] } as Exercise;
    const r = await answer(store, { taskId: "plan-1:glesson:ch-g01-a", exercise: rule });
    await flush();
    expect(r.outcome).toBe("incorrect");
    expect(calls.record).toEqual([]);
  });

  it("records nothing for a correct answer, an unrelated answer, comprehension or Diagnosis", async () => {
    const { store, calls } = fakeStore();
    await answer(store, { response: { kind: "typed", text: "receive" } });
    await answer(store, { response: { kind: "typed", text: "zzzzzzzz" } });
    await answer(store, { exercise: { ...recall, evidenceType: "comprehension" } });
    await answer(store, { taskId: "diagnosis" });
    await flush();
    expect(calls.record).toEqual([]);
  });

  it("still resolves the answer when recording fails, after one retry", async () => {
    let n = 0;
    const { store } = fakeStore({
      recordSpellingError: async () => {
        n++;
        throw new StoreError("offline");
      },
    });
    const r = await answer(store);
    await flush();
    expect(r.outcome).toBe("incorrect");
    expect(n).toBe(2);
  });

  it("never hands the answer text to a store call or a log", async () => {
    const logs = (["log", "warn", "error", "info", "debug"] as const).map((m) => vi.spyOn(console, m));
    const { store, calls } = fakeStore({
      recordSpellingError: async (...args: unknown[]) => {
        calls.record.push(args);
        throw new StoreError("offline");
      },
    });
    await answer(store);
    await flush();
    expect(JSON.stringify(calls.record)).not.toContain(SECRET);
    for (const l of logs) expect(JSON.stringify(l.mock.calls)).not.toContain(SECRET);
    vi.restoreAllMocks();
  });
});

describe("planned games", () => {
  const pos = ["noun", "verb", "adjective", "adverb"];
  const words = ["table", "river", "jump", "run", "quick", "tall", "slowly", "often", "chair", "walk"];
  const gameSenses = words.map((lemma, i) => ({
    id: `w${i}`,
    lemma,
    pos: pos[i % 4] as string,
    gloss: `g-${lemma}`,
    example: `Yesterday the ${lemma} was here with us today`,
  }));
  const senseOf = (id: string) => gameSenses.find((s) => s.id === id);
  const gameKinds = (p: { tasks: { taskId: string; kind: string }[] }) =>
    p.tasks.filter((x) => x.kind === "game").map((x) => x.taskId);

  async function study(store: LearningStore) {
    for (const [i, s] of gameSenses.entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `old:learn:${s.id}|i${i}`,
        attemptOrdinal: 1,
        itemId: `i${i}`,
        itemVersion: 1,
        evidenceType: "comprehension",
        phase: "initial",
        familyId: `f${i}`,
        senseIds: [s.id],
      });
      await store.submitAttempt({
        opportunityId: opp,
        operationId: crypto.randomUUID(),
        outcome: "correct",
        confidence: "knew",
        aided: false,
      });
    }
  }

  it("gives a day with no study task a vocabulary and a grammar game, alternating by seq", async () => {
    const { store, advance } = setup();
    await study(store);
    const a = await planToday(store, [], undefined, undefined, undefined, senseOf);
    const first = gameKinds(a);
    expect(first).toHaveLength(2);
    expect(first[0]).toMatch(/^game:order:/);
    expect(first[1]).toMatch(/^game:memory:/);
    expect(a.tasks.some((x) => x.kind === "day_assessment")).toBe(false);
    for (const x of a.tasks) await finishTask(store, a.id, x.taskId);
    await store.markDayAssessed(a.id);
    advance(HOUR);
    const b = await startNextLearningDay(store, [], undefined, undefined, undefined, senseOf);
    expect(b.seq).toBe(2);
    expect(gameKinds(b).map((id) => id.split(":")[1])).toEqual(["tiles", "sort"]);
  });

  it("plans no games without sense data, and never carries a game to the next day", async () => {
    const { store } = setup();
    await study(store);
    expect(gameKinds(await planToday(store, []))).toEqual([]);
    const { store: s2, advance: adv2 } = setup();
    await study(s2);
    const a = await planToday(s2, [], undefined, undefined, undefined, senseOf);
    adv2(24 * HOUR);
    const b = await planToday(s2, [], undefined, undefined, undefined, senseOf);
    expect(b.id).not.toBe(a.id);
    expect(b.tasks.some((x) => x.kind === "prior_learner_action")).toBe(false);
    expect(gameKinds(b)).toHaveLength(2);
  });

  it("uses a word learned today only when its learn task is planned, after the recalls", async () => {
    const { store } = setup();
    await study(store);
    const a = await planToday(store, ["s1"], undefined, undefined, undefined, (id) =>
      id === "s1" ? { id: "s1", lemma: "novel", pos: "noun", gloss: "g", example: "Yesterday the novel was here with us today" } : senseOf(id),
    );
    expect(a.tasks.map((x) => x.taskId)).toContain("learn:s1");
    const lastRecall = Math.max(...a.tasks.map((x, i) => (x.kind === "same_day_recall" ? i : -1)));
    for (const g of gameKinds(a)) {
      const ids = g.split(":")[2]!.split("+");
      if (ids.includes("s1")) expect(a.tasks.findIndex((x) => x.taskId === g)).toBeGreaterThan(lastRecall);
    }
    expect(a.tasks.at(-1)?.taskId).toBe("assess");
  });
});

describe("planned games and spelling practice", () => {
  const LEMMAS: Record<string, string> = {
    a: "committee",
    b: "accommodate",
    c: "address",
    d: "success",
    e: "occurrence",
  };
  const others = ["table", "river", "jump", "run", "quick", "tall", "slowly", "often"];
  const pos = ["noun", "verb", "adjective", "adverb"];
  const sensesById = new Map(
    [
      ...Object.entries(LEMMAS).map(([id, lemma], i) => ({ id, lemma, pos: pos[i % 4] as string })),
      ...others.map((lemma, i) => ({ id: `w${i}`, lemma, pos: pos[i % 4] as string })),
    ].map((s) => [s.id, { ...s, gloss: `g-${s.lemma}`, example: `Yesterday the ${s.lemma} was here with us today` }]),
  );
  const senseOf = (id: string) => sensesById.get(id);
  const lemmaOf = (id: string) => LEMMAS[id];

  it("plans no game on a sense of the day's spelling tasks, while games are still planned", async () => {
    const { store, advance } = setup();
    // Other senses are studied too (earlier, so the spelling words are the most recent), so games have words besides the spelling ones.
    for (const [i] of others.entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `old:learn:w${i}|i${i}`,
        attemptOrdinal: 1,
        itemId: `i${i}`,
        itemVersion: 1,
        evidenceType: "comprehension",
        phase: "initial",
        familyId: `f${i}`,
        senseIds: [`w${i}`],
      });
      await store.submitAttempt({
        opportunityId: opp,
        operationId: crypto.randomUUID(),
        outcome: "correct",
        confidence: "knew",
        aided: false,
      });
    }
    const rows: SpellingErrorRow[] = [];
    let seq = 0;
    for (const ids of [Object.keys(LEMMAS), Object.keys(LEMMAS)]) {
      const planId = await store.startLearningDay(
        seq,
        ids.map((s) => ({ id: `learn:${s}`, kind: "unassigned_new_sense" as const, minutes: 6 })),
      );
      seq += 1;
      for (const s of ids) {
        const opp = await store.allocateOpportunity({
          taskSlotId: `${planId}:learn:${s}|r-${s}`,
          attemptOrdinal: 1,
          itemId: `r-${s}`,
          itemVersion: 1,
          evidenceType: "recall",
          phase: "initial",
          familyId: `fam-${s}`,
          senseIds: [s],
        });
        await store.submitAttempt({
          opportunityId: opp,
          operationId: crypto.randomUUID(),
          outcome: "correct",
          confidence: "knew",
          aided: false,
        });
        await store.completeTask(planId, `learn:${s}`);
      }
      await store.markDayAssessed(planId);
      for (const s of seq === 1 ? ["a", "b"] : ["c"]) {
        rows.push({
          opportunityId: `e${seq}-${s}`,
          senseId: s,
          planId,
          localDay: "2026-12-10",
          source: "study" as const,
          aided: false,
          categories: ["double_missing"],
          typo: false,
        });
      }
      advance(24 * HOUR);
    }
    store.listSpellingErrors = async () => ({ recent: rows, counts: [] });
    const plan = await planToday(store, [], () => true, undefined, lemmaOf, senseOf);
    const spelling = plan.tasks.filter((x) => x.kind === "spelling_practice" || x.kind === "spelling_transfer");
    expect(spelling.length).toBeGreaterThan(0);
    const spellingSenses = new Set(
      spelling.flatMap((x) => (/^(?:spell|transfer):[a-z_]+:(.+)$/.exec(x.taskId)?.[1] ?? "").split("+")),
    );
    expect(spellingSenses.size).toBeGreaterThan(0);
    const games = plan.tasks.filter((x) => x.kind === "game");
    expect(games.length).toBeGreaterThan(0);
    for (const g of games) {
      for (const id of g.taskId.split(":")[2]!.split("+")) expect(spellingSenses.has(id)).toBe(false);
    }
  });
});

describe("skill practice planning", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const st = (meaning: "knows" | "needs_practice" | "not_checked", spelling: "knows" | "needs_practice" | "not_checked") =>
    ({ meaning, spelling });
  const plan = (statuses: [string, ReturnType<typeof st>][], excluded: string[] = []) =>
    planSkillPractice({
      statuses: new Map(statuses),
      studied: ids,
      excluded: new Set(excluded),
      playable: () => true,
    });

  it("orders words by need and takes at most six", () => {
    const task = plan([
      ["a", st("knows", "not_checked")],
      ["b", st("knows", "needs_practice")],
      ["c", st("needs_practice", "needs_practice")],
      ["d", st("needs_practice", "knows")],
      ["e", st("knows", "knows")],
      ["f", st("knows", "not_checked")],
      ["g", st("knows", "not_checked")],
      ["h", st("knows", "not_checked")],
    ]);
    expect(task).toMatchObject({ id: "focus:c+b+d+a+f+g", kind: "skill_practice", minutes: 6 });
  });

  it("plans nothing when every word knows both, or fewer than three need work", () => {
    expect(plan(ids.map((id) => [id, st("knows", "knows")] as [string, ReturnType<typeof st>]))).toBeNull();
    expect(plan([["a", st("knows", "needs_practice")], ["b", st("knows", "needs_practice")]])).toBeNull();
  });

  it("leaves out words learned or assessed in this plan", () => {
    const all = ["a", "b", "c", "d"].map((id) => [id, st("knows", "needs_practice")] as [string, ReturnType<typeof st>]);
    expect(plan(all, ["a"])?.id).toBe("focus:b+c+d");
    expect(plan(all, ["a", "b"])).toBeNull();
    expect(plan(all)?.id).toBe("focus:a+b+c+d");
  });

  it("offers a word with spelling known and meaning not checked, after the words that need work", () => {
    const task = plan([
      ["a", st("not_checked", "knows")],
      ["b", st("knows", "needs_practice")],
      ["c", st("knows", "needs_practice")],
      ["d", st("knows", "needs_practice")],
    ]);
    expect(task?.id).toBe("focus:b+c+d+a");
  });

  it("counts an independent rewrite answer as spelling evidence", () => {
    const at = new Date("2027-01-10T10:00:00Z");
    const s = wordStatuses(
      [
        {
          opportunityId: "o1",
          taskSlotId: "p1:focus:a+b+c|gen:rewrite:a",
          itemId: "gen:rewrite:a",
          familyId: "a-gen-rewrite",
          senseIds: ["a"],
          evidenceType: "recall" as const,
          phase: "practice" as const,
          outcome: "incorrect" as const,
          confidence: "knew" as const,
          aided: false,
          submittedAt: at,
        },
      ],
      new Date(at.getTime() + 1000),
    );
    expect(s.get("a")?.spelling).toBe("needs_practice");
  });

  it("derives statuses from answers and ignores games and aided answers", () => {
    const at = new Date("2027-01-10T10:00:00Z");
    const answer = (n: number, itemId: string, over: Record<string, unknown> = {}) => ({
      opportunityId: `o${n}`,
      taskSlotId: `p1:learn:a|${itemId}`,
      itemId,
      familyId: "f",
      senseIds: ["a"],
      evidenceType: "recall" as const,
      phase: "initial" as const,
      outcome: "correct" as const,
      confidence: "knew" as const,
      aided: false,
      submittedAt: new Date(at.getTime() + n),
      ...over,
    });
    const s = wordStatuses(
      [
        answer(1, "gen:recall:a", { outcome: "incorrect" }),
        answer(2, "gen:gloss:a"),
        answer(3, "gen:recall:a", { taskSlotId: "p1:game:memory:a|x" }),
      ],
      new Date(at.getTime() + 1000),
    );
    expect(s.get("a")).toEqual({ meaning: "knows", spelling: "needs_practice" });
  });

  it("gives play the statuses a focus task was planned from, fixed for the day", async () => {
    const { store, advance } = setup();
    const answer = async (planId: string, n: number, itemId: string, outcome: "correct" | "incorrect") => {
      const opp = await store.allocateOpportunity({
        taskSlotId: `${planId}:learn:s1|${itemId}`,
        attemptOrdinal: n,
        itemId,
        itemVersion: 1,
        evidenceType: "recall",
        phase: "initial",
        familyId: `fam-${n}`,
        senseIds: ["s1"],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome, confidence: "knew", aided: false });
    };
    const day1 = await store.startLearningDay(0, [{ id: "learn:s1", kind: "unassigned_new_sense", minutes: 6 }]);
    await answer(day1, 1, "gen:gloss:s1", "correct");
    await answer(day1, 2, "gen:recall:s1", "incorrect");
    await store.completeTask(day1, "learn:s1");
    await store.markDayAssessed(day1);
    advance(24 * HOUR);
    const day2 = await store.startLearningDay(1, [{ id: "focus:s1+s2+s3", kind: "skill_practice", minutes: 3 }]);
    advance(HOUR);
    // A later answer today would make spelling known; the day's focus items do not change.
    await answer(day2, 3, "gen:recall:s1", "correct");
    const focusOf = await focusStatusesFor(store, day2);
    expect(focusOf("s1")).toEqual({ meaning: "knows", spelling: "needs_practice" });
    expect(focusOf("s2")).toBeUndefined();
    const items = exercisesForTask("focus:s1", [], [], genSenses, focusOf);
    expect(items.map((x) => x.exercise.id)).toEqual(["gen:recall:s1"]);
    expect(await focusStatusesFor(store, crypto.randomUUID()).then((f) => f("s1"))).toBeUndefined();
  });
});

describe("grammar planning", () => {
  const rule = (id: string): GrammarRule => ({
    id,
    unitId: id.slice(0, 6),
    stage: 1,
    title: id,
    body: id,
    examples: ["One example sentence goes here today.", "Another example sentence goes here too."],
    exerciseIds: [],
  });
  function exercisesOf(ruleId: string): Exercise[] {
    const base = (n: number) => ({
      id: `${ruleId}-e${n}`,
      version: 1,
      familyId: `${ruleId}-f${n}`,
      senseIds: [`rule:${ruleId}`],
      skill: "grammar" as const,
      template: "suitcase" as const,
      licence,
    });
    const choice = (n: number): Exercise => ({
      ...base(n),
      evidenceType: "comprehension",
      kind: "choice",
      passage: null,
      prompt: "p",
      options: ["a", "b"],
      correctIndex: 0,
      evidence: null,
    });
    const recall = (n: number): Exercise => ({ ...base(n), evidenceType: "recall", kind: "typed", prompt: "p", acceptedAnswers: ["x"] });
    return [choice(1), choice(2), choice(3), recall(4), recall(5), choice(6)];
  }
  const A = "ch-g01-a";
  const B = "ch-g01-b";
  const grammar: GrammarSource = {
    current: [rule(A), rule(B)],
    rules: [rule(A), rule(B)],
    exercises: [...exercisesOf(A), ...exercisesOf(B)],
  };

  /** Answer every lesson item correctly through the real task items. */
  async function playLesson(store: LearningStore, planId: string, taskId: string, seen = []) {
    const items = exercisesForTask(taskId, grammar.exercises, seen);
    for (const [i, { exercise, phase }] of items.entries()) {
      await recordAnswer(store, {
        taskId: `${planId}:${taskId}`,
        attemptOrdinal: 1 + i,
        exercise,
        phase,
        response: exercise.kind === "typed" ? { kind: "typed", text: "x" } : { kind: "choice", index: 0 },
        confidence: "knew",
        aided: false,
        operationId: crypto.randomUUID(),
      });
    }
    await finishTask(store, planId, taskId);
  }

  it("plans no grammar without grammar data", async () => {
    const { store } = setup();
    const a = await planToday(store, []);
    expect(a.tasks).toEqual([]);
  });

  it("plans the first lesson, then a check of it and the next lesson once due", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, [], undefined, undefined, undefined, undefined, undefined, grammar);
    expect(a.tasks.map((x) => [x.taskId, x.kind, x.minutes])).toEqual([[`glesson:${A}`, "grammar_lesson", 6]]);
    await playLesson(store, a.id, `glesson:${A}`);
    advance(25 * HOUR);
    const b = await planToday(store, [], undefined, undefined, undefined, undefined, undefined, grammar);
    expect(b.tasks.map((x) => [x.taskId, x.kind, x.minutes])).toEqual([
      [`gcheck:${A}`, "grammar_check", 2],
      [`glesson:${B}`, "grammar_lesson", 6],
    ]);
    // A grammar task is never carried to the next day.
    advance(25 * HOUR);
    const c = await planToday(store, [], undefined, undefined, undefined, undefined, undefined, grammar);
    expect(c.tasks.every((x) => x.kind === "grammar_check" || x.kind === "grammar_lesson")).toBe(true);
  });

  it("keeps rule evidence out of vocabulary word statuses and vocabulary planning", async () => {
    const { store } = setup();
    const a = await planToday(store, [], undefined, undefined, undefined, undefined, undefined, grammar);
    await playLesson(store, a.id, `glesson:${A}`);
    const attempts = await store.listPlanAttempts(a.id);
    expect(attempts.length).toBe(3);
    expect(attempts.every((x) => x.senseIds[0] === `rule:${A}`)).toBe(true);
    expect([...wordStatuses(attempts, new Date(), undefined).keys()]).toEqual([]);
    await store.markDayAssessed(a.id);
    const next = await startNextLearningDay(store, ["s1"]);
    expect(next.tasks.map((x) => x.taskId).filter((id) => /^(learn|check|recall):/.test(id))).toEqual([
      "learn:s1",
      "recall:s1",
    ]);
  });

  it("leaves rule units out of the studied senses", () => {
    const ev = (senseId: string, at: number) => ({
      id: `${senseId}-${at}`,
      senseId,
      phase: "initial" as const,
      evidenceType: "recall" as const,
      outcome: "correct" as const,
      confidence: "knew" as const,
      aided: false,
      itemFamilyId: "f",
      itemValid: true,
      submittedAt: new Date(at),
    });
    expect(studiedSenseIds([ev("a", 1), ev(`rule:${A}`, 5), ev("b", 3)])).toEqual(["b", "a"]);
  });

  it("lets the order game use an example sentence of a taught rule", async () => {
    const { store } = setup();
    const a0 = await planToday(store, [], undefined, undefined, undefined, undefined, undefined, grammar);
    await playLesson(store, a0.id, `glesson:${A}`);
    await finishTask(store, a0.id, `glesson:${A}`);
    await store.markDayAssessed(a0.id);
    const words = ["table", "river", "jump", "run"].map((lemma, i) => ({
      id: `w${i}`,
      lemma,
      pos: "noun",
      gloss: `g-${lemma}`,
      example: `Yesterday the ${lemma} was here with us today`,
    }));
    for (const [i, w] of words.entries()) {
      const opp = await store.allocateOpportunity({
        taskSlotId: `old:learn:${w.id}|i${i}`,
        attemptOrdinal: 1,
        itemId: `i${i}`,
        itemVersion: 1,
        evidenceType: "comprehension",
        phase: "initial",
        familyId: `f${i}`,
        senseIds: [w.id],
      });
      await store.submitAttempt({ opportunityId: opp, operationId: crypto.randomUUID(), outcome: "correct", confidence: "knew", aided: false });
    }
    const senseOf = (id: string) => words.find((w) => w.id === id);
    const next = await startNextLearningDay(store, [], undefined, undefined, undefined, senseOf, undefined, grammar);
    const orders = next.tasks.filter((x) => x.kind === "game" && x.taskId.startsWith("game:order:")).map((x) => x.taskId);
    expect(orders.length).toBeGreaterThan(0);
    const ids = orders[0]!.split(":")[2]!.split("+");
    expect(ids.filter((id) => id.startsWith("rx."))).toEqual([`rx.${A}.0`]);
    expect(orders[0]).not.toContain("rule:");
  });
});
