import { describe, expect, it } from "vitest";
import type { Exercise } from "../content/exercise";
import { createMemoryStore } from "../data/memoryStore";
import { StoreError, type LearningStore } from "../data/learningStore";
import { finishTask, recordAnswer } from "./attempt";
import { planToday } from "./planToday";
import { exercisesForTask } from "./taskExercises";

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

async function answerAll(store: LearningStore, taskId: string, phase: "initial" | "delayed", list: Exercise[]) {
  let n = 1;
  for (const ex of list) {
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

describe("planToday", () => {
  it("plans learn tasks once per day", async () => {
    const { store } = setup();
    const a = await planToday(store, senses);
    expect(a.tasks.map((x) => x.taskId)).toEqual(["learn:s1", "learn:s2", "learn:s3"]);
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
    expect(b.tasks.map((x) => x.taskId)).toEqual(["learn:s1", "learn:s3"]);
    expect(b.tasks.every((x) => x.kind === "prior_learner_action")).toBe(true);
  });

  it("plans a check after initial evidence and 25 hours", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"]);
    const initial = exercisesForTask("learn:s1", bank, []);
    await answerAll(store, "learn:s1", "initial", initial.map((x) => x.exercise));
    await finishTask(store, a.id, "learn:s1");
    advance(25 * HOUR);
    const b = await planToday(store, ["s1"]);
    expect(b.tasks.map((x) => [x.taskId, x.kind])).toEqual([["check:s1", "matured_assigned_check"]]);
    const events = await store.listEvidenceEvents();
    const check = exercisesForTask("check:s1", bank, events);
    expect(check).toHaveLength(1);
    expect(check[0]?.phase).toBe("delayed");
    expect(check[0]?.exercise.familyId).toBe("fam-r2");
  });
});

describe("planToday with a playable rule", () => {
  const playable = (taskId: string, events: Parameters<typeof exercisesForTask>[2]) =>
    exercisesForTask(taskId, bank, events).length > 0;

  it("does not plan a check with no unseen exercise, nor carry one forward", async () => {
    const { store, advance } = setup();
    const a = await planToday(store, ["s1"], playable);
    const initial = exercisesForTask("learn:s1", bank, []);
    await answerAll(store, "learn:s1", "initial", initial.map((x) => x.exercise));
    await finishTask(store, a.id, "learn:s1");
    advance(25 * HOUR);
    const b = await planToday(store, ["s1"], playable);
    expect(b.tasks.map((x) => x.taskId)).toEqual(["check:s1"]);
    // The last unseen family is answered with a hint (mastery ignores it): the check stays
    // due, but nothing unseen is left, so tomorrow neither carries nor plans it.
    const check = exercisesForTask("check:s1", bank, await store.listEvidenceEvents());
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
    expect(r.every((x) => x.phase === "initial")).toBe(true);
  });
  it("returns [] for unknown ids", () => {
    expect(exercisesForTask("nope", bank, [])).toEqual([]);
    expect(exercisesForTask("learn:zz", bank, [])).toEqual([]);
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
    expect(next.tasks.map((t) => t.taskId)).toEqual(["learn:s1", "learn:s2", "learn:s3"]);
  });
});
