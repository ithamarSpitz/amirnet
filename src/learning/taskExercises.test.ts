import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { SeenFamily } from "../data/learningStore.ts";
import { exercisesForTask } from "./taskExercises.ts";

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
