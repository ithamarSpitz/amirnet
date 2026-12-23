// S20-T1: found by the scripted learner (src/journey.test.ts). A word with only three batch
// families could never verify (two delayed checks need two families the lesson did not use),
// so the country gate stayed closed; and a word whose first answers failed was never taught
// again.
import { describe, expect, it } from "vitest";
import type { Exercise } from "../content/exercise.ts";
import type { SeenFamily } from "../data/learningStore.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import { evaluateSense } from "../core/mastery.ts";
import { finishTask, recordAnswer } from "./attempt.ts";
import { isGeneratedFamily } from "./generatedItems.ts";
import { planCurrent } from "./planToday.ts";
import { exercisesForTask, packsPlayable } from "./taskExercises.ts";
import { resumedItemKind } from "./wordSkills.ts";

const licence = { source: "test", licence: "CC0", attribution: "none" };
const HOUR = 3_600_000;

function ex(id: string, familyId: string, senseIds: string[], evidenceType: "recall" | "comprehension"): Exercise {
  return {
    id,
    version: 1,
    familyId,
    senseIds,
    evidenceType,
    skill: "vocabulary",
    template: "suitcase",
    licence,
    kind: "typed",
    prompt: "p",
    acceptedAnswers: ["right"],
  };
}

const sense = { id: "w1", lemma: "right", pos: "noun", gloss: "g", example: "It is the right answer." };
const bank = [
  ex("r", "w1-f1", ["w1"], "recall"),
  ex("c1", "w1-f2", ["w1"], "comprehension"),
  ex("c2", "w1-f3", ["w1"], "comprehension"),
];
const seen = (...families: string[]): SeenFamily[] => families.map((familyId) => ({ senseId: "w1", familyId }));

describe("delayed check without a batch family left", () => {
  it("is a generated check in its own family, the next unused variant each time", () => {
    const first = exercisesForTask("check:w1", bank, seen("w1-f1", "w1-f2", "w1-f3"), [sense]);
    expect(first).toHaveLength(1);
    expect(first[0]?.phase).toBe("delayed");
    expect(first[0]?.exercise.id).toBe("gen:check:1:w1");
    expect(isGeneratedFamily(first[0]!.exercise.familyId)).toBe(true);
    const second = exercisesForTask("check:w1", bank, seen("w1-f1", "w1-f2", "w1-f3", "w1-gen-check1"), [sense]);
    expect(second[0]?.exercise.id).toBe("gen:check:2:w1");
    expect(second[0]?.exercise.familyId).not.toBe(first[0]?.exercise.familyId);
    // A failed cycle needs two more families, so there is always a next variant.
    const third = exercisesForTask("check:w1", bank, seen("w1-f1", "w1-f2", "w1-f3", "w1-gen-check1", "w1-gen-check2"), [sense]);
    expect(third[0]?.exercise.id).toBe("gen:check:3:w1");
  });

  it("still prefers an unseen batch family, and gives nothing without sense data", () => {
    expect(exercisesForTask("check:w1", bank, seen("w1-f1", "w1-f2"), [sense])[0]?.exercise.id).toBe("c2");
    expect(exercisesForTask("check:w1", bank, seen("w1-f1", "w1-f2", "w1-f3"))).toEqual([]);
  });

  it("asks a family shared by several words only when nothing else is left", () => {
    const shared = ex("m", "w1-f4", ["w1", "w2"], "comprehension");
    const all = [...bank, shared];
    expect(exercisesForTask("check:w1", all, seen("w1-f1", "w1-f2"), [sense])[0]?.exercise.id).toBe("c2");
    expect(exercisesForTask("check:w1", all, seen("w1-f1", "w1-f2", "w1-f3"), [sense])[0]?.exercise.id).toBe("gen:check:1:w1");
    expect(exercisesForTask("check:w1", all, seen("w1-f1", "w1-f2", "w1-f3"))[0]?.exercise.id).toBe("m");
  });

  it("lets a three-family word reach verified", async () => {
    let t = new Date("2026-12-10T08:00:00Z").getTime();
    const store = createMemoryStore({ now: () => new Date(t) });
    const play = async (taskId: string, planId: string, items: ReturnType<typeof exercisesForTask>) => {
      let n = 0;
      for (const { exercise, phase } of items) {
        t += 1000;
        await recordAnswer(store, {
          taskId: `${planId}:${taskId}`,
          attemptOrdinal: 1,
          exercise,
          phase,
          response: { kind: "typed", text: "right" },
          confidence: "knew",
          aided: false,
          operationId: crypto.randomUUID(),
        });
        n++;
      }
      return n;
    };
    const senses = [sense];
    const day = async (task: string, extra: (planId: string) => Promise<void> = async () => {}) => {
      const plan = await planCurrent(store, ["w1"], (id, s) => bank.length > 0 && exercisesForTask(id, bank, s, senses).length > 0);
      const planned = plan.tasks.find((x) => x.taskId === task);
      expect(planned, `${task} is planned`).toBeDefined();
      await play(task, plan.id, exercisesForTask(task, bank, await store.listSeenFamilies(), senses));
      await extra(plan.id);
      await finishTask(store, plan.id, task);
    };
    await day("learn:w1", async (planId) => {
      // The same-day independent recall completes the initial evidence.
      await play("recall:w1", planId, exercisesForTask("recall:w1", bank, [], senses));
    });
    const verified = async () => evaluateSense(await store.listEvidenceEvents(), new Date(t)).state;
    for (const step of ["check:w1", "check:w1"]) {
      t += 73 * HOUR;
      await day(step);
    }
    expect(await verified()).toBe("verified");
  });
});

describe("a word whose first evidence failed", () => {
  it("is planned for teaching again on the next learning day", async () => {
    let t = new Date("2026-12-10T08:00:00Z").getTime();
    const store = createMemoryStore({ now: () => new Date(t) });
    const first = await planCurrent(store, ["w1"], () => true);
    expect(first.tasks.map((x) => x.taskId)).toContain("learn:w1");
    const items = exercisesForTask("learn:w1", bank, [], [sense]);
    for (const { exercise, phase } of items) {
      t += 1000;
      await recordAnswer(store, {
        taskId: `${first.id}:learn:w1`,
        attemptOrdinal: 1,
        exercise,
        phase,
        response: { kind: "typed", text: "wrong" },
        confidence: "guessed",
        aided: false,
        operationId: crypto.randomUUID(),
      });
    }
    await finishTask(store, first.id, "learn:w1");
    const events = await store.listEvidenceEvents();
    expect(evaluateSense(events, new Date(t)).state).toBe("learning");
    t += 24 * HOUR;
    const next = await planCurrent(store, ["w1"], () => true);
    expect(next.seq).toBe(2);
    expect(next.tasks.map((x) => x.taskId)).toContain("learn:w1");
  });
});

describe("a practice set never asks the same question twice", () => {
  const A = { id: "a", lemma: "apple", pos: "noun", gloss: "ga" };
  const B = { id: "b", lemma: "bread", pos: "noun", gloss: "gb" };

  it("fills a set with a word whose gloss question the set does not hold yet", async () => {
    const { buildPracticeSet } = await import("./practiceSet.ts");
    const { genGlossChoice } = await import("./generatedItems.ts");
    const planned = genGlossChoice(A, [A, B]);
    const result = buildPracticeSet({
      questions: [{ taskId: "focus:a", exercise: planned, phase: "practice" }],
      currentHistory: [
        {
          taskId: "focus:a",
          itemId: planned.id,
          senseIds: ["a"],
          exerciseKind: "choice",
          evidenceType: "comprehension",
          phase: "practice",
          outcome: "correct",
          confidence: "knew",
          aided: false,
          source: "planned",
        },
      ],
      meaningCandidates: { today: [A, B], studied: [] },
    });
    expect(result.nextQuestion?.source).toBe("filler");
    expect(result.nextQuestion?.exercise.id).toBe("gen:gloss:b");
  });

  it("lets a lesson use an exercise of its own word before one shared with another word", () => {
    const shared = ex("shared", "w1-f0", ["w1", "w2"], "comprehension");
    const own = [shared, ...bank];
    const items = exercisesForTask("learn:w1", own, [], [sense]);
    expect(items.map((x) => x.exercise.id)).toEqual(["c1", "r"]);
  });
});

describe("packsPlayable (the wiring App.tsx uses)", () => {
  it("counts a generated delayed check as playable only when the pack's senses are passed", () => {
    const pack = { exercises: bank, senses: [sense] };
    const all = seen("w1-f1", "w1-f2", "w1-f3");
    expect(packsPlayable([pack], "check:w1", all)).toBe(true);
    expect(packsPlayable([{ exercises: bank, senses: [] }], "check:w1", all)).toBe(false);
    expect(packsPlayable([], "check:w1", all)).toBe(false);
  });
});

describe("a restored practice set", () => {
  it("counts every typed generated id as typed, including the delayed check", () => {
    const none = new Map<string, Exercise["kind"]>();
    for (const id of ["gen:recall:w1", "gen:cloze:w1", "gen:rewrite:w1", "gen:spell-practice:x:w1", "gen:check:1:w1", "gen:check:12:w1"]) {
      expect(resumedItemKind(id, none), id).toBe("typed");
    }
    expect(resumedItemKind("gen:gloss:w1", none)).toBe("choice");
    expect(resumedItemKind("gen:match:p", none)).toBe("choice");
    expect(resumedItemKind("c1", new Map([["c1", "match"]]))).toBe("match");
  });
});

describe("a word that failed after it was verified", () => {
  it("is planned for teaching again", async () => {
    let t = new Date("2026-12-10T08:00:00Z").getTime();
    const store = createMemoryStore({ now: () => new Date(t) });
    const answer = async (taskId: string, e: Exercise, phase: "initial" | "delayed" | "practice", text: string) => {
      t += 1000;
      await recordAnswer(store, {
        taskId,
        attemptOrdinal: 1,
        exercise: e,
        phase,
        response: { kind: "typed", text },
        confidence: "knew",
        aided: false,
        operationId: crypto.randomUUID(),
      });
    };
    const [r, c1, c2] = bank as [Exercise, Exercise, Exercise];
    await answer("p1:learn:w1", r, "initial", "right");
    await answer("p1:learn:w1", c1, "initial", "right");
    t += 73 * HOUR;
    await answer("p2:check:w1", c2, "delayed", "right");
    t += 73 * HOUR;
    await answer("p3:check:w1", { ...r, id: "r2", familyId: "w1-f9" }, "delayed", "right");
    expect(evaluateSense(await store.listEvidenceEvents(), new Date(t)).state).toBe("verified");
    t += 24 * HOUR;
    await answer("p4:check:w1", r, "delayed", "wrong");
    expect(evaluateSense(await store.listEvidenceEvents(), new Date(t)).state).toBe("relearning");
    t += 24 * HOUR;
    const plan = await planCurrent(store, ["w1"], () => true);
    expect(plan.tasks.map((x) => x.taskId)).toContain("learn:w1");
  });
});
