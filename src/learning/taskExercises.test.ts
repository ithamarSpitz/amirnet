import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import type { EvidenceEvent } from "../core/mastery.ts";
import { exercisesForTask } from "./taskExercises.ts";

const pack = loadSamplePack();
const sense = pack.senses[0]!.id;
const own = pack.exercises.filter((e) => e.senseIds.includes(sense));
const families = [...new Set(own.map((e) => e.familyId))];

function ev(familyId: string, aided: boolean): EvidenceEvent {
  return {
    id: crypto.randomUUID(),
    senseId: sense,
    phase: "delayed",
    evidenceType: "recall",
    outcome: "correct",
    confidence: "knew",
    aided,
    itemFamilyId: familyId,
    itemValid: true,
    submittedAt: new Date("2027-01-10T10:00:00Z"),
  };
}

describe("exercisesForTask check", () => {
  it("prefers unseen families, then reuses a family answered only with a hint", () => {
    const allButOne = families.slice(0, -1).map((f) => ev(f, false));
    const last = families[families.length - 1]!;
    expect(exercisesForTask(`check:${sense}`, pack.exercises, allButOne)[0]?.exercise.familyId).toBe(last);
    const hinted = [...allButOne, ev(last, true)];
    expect(exercisesForTask(`check:${sense}`, pack.exercises, hinted)[0]?.exercise.familyId).toBe(last);
    const counted = [...allButOne, ev(last, false)];
    expect(exercisesForTask(`check:${sense}`, pack.exercises, counted)).toEqual([]);
  });
});
