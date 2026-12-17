import { describe, expect, it } from "vitest";
import { attemptSeed, shuffledOrder } from "./shuffle.ts";

describe("shuffledOrder", () => {
  it("is deterministic for a seed", () => {
    expect(shuffledOrder(4, "a|b|1|2026-01-01")).toEqual(shuffledOrder(4, "a|b|1|2026-01-01"));
  });

  it("is a permutation of all indices", () => {
    for (const n of [0, 1, 2, 3, 4, 5]) {
      const order = shuffledOrder(n, `seed-${n}`);
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });

  it("gives different orders for different seeds (at least 90% of 100 pairs)", () => {
    let different = 0;
    for (let i = 0; i < 100; i++) {
      const a = shuffledOrder(4, attemptSeed("t", `ex${i}`, 1, "2026-01-01"));
      const b = shuffledOrder(4, attemptSeed("t", `ex${i}`, 2, "2026-01-01"));
      if (a.join() !== b.join()) different++;
    }
    expect(different).toBeGreaterThanOrEqual(90);
  });
});
