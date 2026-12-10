import { describe, expect, it } from "vitest";
import { Rating } from "ts-fsrs";
import {
  applyAttempt,
  DESIRED_RETENTION,
  newMemoryCard,
  ratingFor,
  type AttemptOutcome,
  type Confidence,
} from "./fsrs";

const t0 = new Date("2026-01-01T00:00:00Z");
const day = 86_400_000;
const confs: (Confidence | null)[] = ["knew", "hesitated", "guessed", null];
const outcomes: AttemptOutcome[] = [
  "correct",
  "incorrect",
  "uncertain",
  "pending",
  "invalid_item",
  "assisted",
];

describe("ratingFor", () => {
  it("maps correct rows", () => {
    expect(ratingFor("correct", "knew")).toBe(Rating.Good);
    expect(ratingFor("correct", "hesitated")).toBe(Rating.Hard);
    expect(ratingFor("correct", "guessed")).toBe(Rating.Again);
    expect(ratingFor("correct", null)).toBe(Rating.Good);
  });
  it("maps incorrect to Again for any confidence", () => {
    for (const c of confs) expect(ratingFor("incorrect", c)).toBe(Rating.Again);
  });
  it("returns null for non-updating outcomes", () => {
    for (const o of ["uncertain", "pending", "invalid_item", "assisted"] as const)
      for (const c of confs) expect(ratingFor(o, c)).toBeNull();
  });
  it("never returns Easy, nor Hard for incorrect", () => {
    for (const o of outcomes)
      for (const c of confs) {
        const r = ratingFor(o, c);
        expect(r).not.toBe(Rating.Easy);
        if (o === "incorrect") expect(r).not.toBe(Rating.Hard);
      }
  });
});

describe("applyAttempt", () => {
  it("exports desired retention", () => {
    expect(DESIRED_RETENTION).toBe(0.9);
  });
  it("pending leaves the card unchanged", () => {
    const card = newMemoryCard(t0);
    const res = applyAttempt(card, "pending", "knew", t0);
    expect(res.applied).toBe(false);
    expect(res.card).toEqual(card);
  });
  it("correct/knew on a new card schedules later", () => {
    const res = applyAttempt(newMemoryCard(t0), "correct", "knew", t0);
    expect(res.applied).toBe(true);
    expect(res.card.due.getTime()).toBeGreaterThan(t0.getTime());
  });
  it("incorrect is due no later than correct/knew on a reviewed card", () => {
    const reviewed = applyAttempt(newMemoryCard(t0), "correct", "knew", t0).card;
    const now = new Date(reviewed.due.getTime() + day);
    const bad = applyAttempt(reviewed, "incorrect", "knew", now).card;
    const good = applyAttempt(reviewed, "correct", "knew", now).card;
    expect(bad.due.getTime()).toBeLessThanOrEqual(good.due.getTime());
  });
  it("is deterministic", () => {
    const run = () => {
      let c = newMemoryCard(t0);
      c = applyAttempt(c, "correct", "knew", t0).card;
      return applyAttempt(c, "correct", "hesitated", new Date(t0.getTime() + 3 * day)).card;
    };
    expect(run()).toEqual(run());
  });
});
