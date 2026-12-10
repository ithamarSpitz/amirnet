import { describe, expect, it } from "vitest";
import { appendUnlock, evaluateGate, type UnlockEntry } from "./gate";

const ok = { everVerifiedValid: true, nextCheckEarliest: null };
const allTrue = { grammar: true, skills: true, story: true };
const base = {
  countryId: "c1",
  mandatorySenseIds: ["a", "b"],
  senseResults: { a: ok, b: ok },
  conditions: allTrue,
  unlockLog: [] as UnlockEntry[],
};

describe("evaluateGate", () => {
  it("is eligible when everything is verified", () => {
    const r = evaluateGate(base);
    expect(r).toEqual({ alreadyUnlocked: false, eligible: true, missing: [] });
  });

  it("blocks on a never-verified sense with its check date", () => {
    const d = new Date("2027-01-01T00:00:00Z");
    const r = evaluateGate({
      ...base,
      senseResults: { a: ok, b: { everVerifiedValid: false, nextCheckEarliest: d } },
    });
    expect(r.eligible).toBe(false);
    expect(r.missing).toEqual([{ unit: "b", reason: "not_verified", nextCheckEarliest: d }]);
  });

  it("does not block on a sense that was verified earlier", () => {
    expect(evaluateGate({ ...base, senseResults: { a: ok, b: { ...ok, nextCheckEarliest: new Date() } } }).eligible).toBe(true);
  });

  it("never re-locks an unlocked country", () => {
    const r = evaluateGate({
      ...base,
      senseResults: { a: ok, b: { everVerifiedValid: false, nextCheckEarliest: null } },
      unlockLog: [{ countryId: "c1", unlockedAt: new Date() }],
    });
    expect(r.alreadyUnlocked).toBe(true);
    expect(r.eligible).toBe(true);
    expect(r.missing).toHaveLength(1);
  });

  it("blocks on a false story condition and on a missing sense", () => {
    const r = evaluateGate({
      ...base,
      senseResults: { a: ok },
      conditions: { ...allTrue, story: false },
    });
    expect(r.eligible).toBe(false);
    expect(r.missing).toEqual([
      { unit: "b", reason: "no_evidence", nextCheckEarliest: null },
      { unit: "story", reason: "story", nextCheckEarliest: null },
    ]);
  });

  it("allows an empty sense list only with all conditions true", () => {
    expect(evaluateGate({ ...base, mandatorySenseIds: [], senseResults: {} }).eligible).toBe(true);
    expect(
      evaluateGate({ ...base, mandatorySenseIds: [], senseResults: {}, conditions: { ...allTrue, grammar: false } }).eligible,
    ).toBe(false);
  });
});

describe("appendUnlock", () => {
  it("is idempotent and does not mutate the input", () => {
    const log: UnlockEntry[] = [];
    const t = new Date("2027-01-01T00:00:00Z");
    const one = appendUnlock(log, "c1", t);
    const two = appendUnlock(one, "c1", new Date("2027-02-01T00:00:00Z"));
    expect(log).toHaveLength(0);
    expect(one).toEqual([{ countryId: "c1", unlockedAt: t }]);
    expect(two).toHaveLength(1);
    expect(two[0]?.unlockedAt).toBe(t);
  });
});
