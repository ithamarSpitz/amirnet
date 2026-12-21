import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { SeenFamily } from "../data/learningStore.ts";
import { exercisesForTask, isSetTask, sensesShownBy } from "./taskExercises.ts";

const pack = loadSamplePack();
const sense = pack.senses[0]!.id;
const own = pack.exercises.filter((e) => e.senseIds.includes(sense));
const families = [...new Set(own.map((e) => e.familyId))];

const seen = (familyId: string): SeenFamily => ({ senseId: sense, familyId });

describe("exercisesForTask check", () => {
  it("uses only unseen families, whatever phase exposed the seen ones", () => {
    const allButOne = families.slice(0, -1).map(seen);
    const last = families[families.length - 1]!;
    expect(exercisesForTask(`check:${sense}`, pack.exercises, allButOne)[0]?.exercise.familyId).toBe(last);
    expect(exercisesForTask(`check:${sense}`, pack.exercises, [...allButOne, seen(last)])).toEqual([]);
  });

  it("never picks a family that has only a practice answer", async () => {
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    const practiced = own.find((e) => e.familyId === families[0])!;
    const oppId = await store.allocateOpportunity({
      taskSlotId: "plan:learn:x|e",
      attemptOrdinal: 1,
      itemId: practiced.id,
      itemVersion: practiced.version,
      evidenceType: practiced.evidenceType,
      phase: "practice",
      familyId: practiced.familyId,
      senseIds: practiced.senseIds,
    });
    await store.submitAttempt({
      opportunityId: oppId,
      operationId: crypto.randomUUID(),
      outcome: "correct",
      confidence: null,
      aided: false,
    });
    expect(await store.listEvidenceEvents()).toEqual([]);
    const picked = exercisesForTask(`check:${sense}`, pack.exercises, await store.listSeenFamilies());
    expect(picked[0]?.exercise.familyId).not.toBe(families[0]);
    expect(picked.length).toBe(1);
  });
});

describe("exercisesForTask spelling tasks", () => {
  const [a, b] = pack.senses;
  const id = (kind: string) => `${kind}:double_missing:${a!.id}+${b!.id}`;

  it("builds one practice-phase typed item per word of a practice task", () => {
    const items = exercisesForTask(id("spell"), pack.exercises, [], pack.senses);
    expect(items.map((x) => x.exercise.id)).toEqual([
      `gen:spell-practice:double_missing:${a!.id}`,
      `gen:spell-practice:double_missing:${b!.id}`,
    ]);
    expect(items.every((x) => x.phase === "practice")).toBe(true);
  });

  it("builds transfer items, and nothing when a word is unknown", () => {
    const items = exercisesForTask(id("transfer"), pack.exercises, [], pack.senses);
    expect(items.map((x) => x.exercise.id)).toEqual([
      `gen:spell-transfer:double_missing:${a!.id}`,
      `gen:spell-transfer:double_missing:${b!.id}`,
    ]);
    expect(exercisesForTask(`transfer:double_missing:${a!.id}+nope`, pack.exercises, [], pack.senses)).toEqual([]);
    expect(exercisesForTask("spell:nonsense:x+y", pack.exercises, [], pack.senses)).toEqual([]);
  });

  it("shows the practice words and nothing for transfer", () => {
    expect(sensesShownBy(id("spell"), pack.exercises, pack.senses)).toEqual([a!.id, b!.id]);
    expect(sensesShownBy(id("transfer"), pack.exercises, pack.senses)).toEqual([]);
  });
});

describe("game tasks", () => {
  it("shows every sense of the game and has no exercises", () => {
    expect(sensesShownBy("game:memory:x+y+z+w", pack.exercises, pack.senses)).toEqual(["x", "y", "z", "w"]);
    expect(exercisesForTask("game:memory:x+y+z+w", pack.exercises, [])).toEqual([]);
  });
});

describe("isSetTask", () => {
  it("is true for learn, check, recall and spelling tasks only", () => {
    for (const id of ["learn:a", "check:a", "recall:a", "spell:silent_letter:a+b", "transfer:silent_letter:a+b"]) {
      expect(isSetTask(id)).toBe(true);
    }
    for (const id of ["game:tiles:a+b", "assess", "set", "sim:1"]) expect(isSetTask(id)).toBe(false);
  });
});
