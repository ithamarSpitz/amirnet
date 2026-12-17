import { describe, expect, it } from "vitest";
import { attemptSeed, shuffledOrder } from "../games/shuffle.ts";
import { loadSamplePack } from "./samplePack.ts";
import type { ChoiceExercise, Exercise } from "./exercise.ts";

const files = import.meta.glob<{ exercises?: Exercise[] }>("../../content/countries/*/batches/*.json", {
  eager: true,
  import: "default",
});

function shippedChoices(): ChoiceExercise[] {
  const all: Exercise[] = [...loadSamplePack().exercises];
  for (const f of Object.values(files)) all.push(...(f.exercises ?? []));
  return all.filter((e): e is ChoiceExercise => e.kind === "choice");
}

describe("shipped choice options after shuffling", () => {
  it("spreads the correct option evenly over the 4 positions", () => {
    const choices = shippedChoices().filter((e) => e.options.length === 4);
    expect(choices.length).toBeGreaterThan(50);
    const counts = [0, 0, 0, 0];
    let total = 0;
    for (const ex of choices) {
      for (let attempt = 1; attempt <= 20; attempt++) {
        const order = shuffledOrder(4, attemptSeed("task", ex.id, attempt, "2026-01-01"));
        counts[order.indexOf(ex.correctIndex)]!++;
        total++;
      }
    }
    for (const c of counts) {
      const share = c / total;
      expect(share).toBeGreaterThanOrEqual(0.2);
      expect(share).toBeLessThanOrEqual(0.3);
    }
  });
});
