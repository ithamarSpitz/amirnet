import { describe, expect, it } from "vitest";
import { evaluateSense, type EvidenceEvent } from "./mastery";

let n = 0;
function ev(p: Partial<EvidenceEvent> & { at: string }): EvidenceEvent {
  const { at, ...rest } = p;
  n += 1;
  return {
    id: `e${String(n).padStart(3, "0")}`,
    senseId: "s1",
    phase: "initial",
    evidenceType: "recall",
    outcome: "correct",
    confidence: "knew",
    aided: false,
    itemFamilyId: "f1",
    itemValid: true,
    submittedAt: new Date(at),
    ...rest,
  };
}

const H = 3_600_000;
const at = (base: string, hours: number) => new Date(new Date(base).getTime() + hours * H).toISOString();
// Sunday 2026-12-27 09:00 and 17:00 Israel time (UTC+2).
const SUN9 = "2026-12-27T07:00:00Z";
const SUN17 = "2026-12-27T15:00:00Z";
const NOW = new Date("2027-01-30T00:00:00Z");

const initial = () => [
  ev({ at: SUN9, evidenceType: "recall", itemFamilyId: "f1" }),
  ev({ at: SUN17, evidenceType: "comprehension", itemFamilyId: "f2" }),
];

function fullCycle(): EvidenceEvent[] {
  const d1 = at(SUN17, 24);
  const d2 = at(d1, 72);
  return [
    ...initial(),
    ev({ at: d1, phase: "delayed", itemFamilyId: "f3" }),
    ev({ at: d2, phase: "delayed", itemFamilyId: "f4" }),
  ];
}

describe("evaluateSense", () => {
  it("is unseen with no events", () => {
    expect(evaluateSense([], NOW)).toEqual({ state: "unseen", everVerifiedValid: false, nextCheckEarliest: null });
  });

  it("rejects a delayed check before 24h after the later initial evidence", () => {
    const events = [...initial(), ev({ at: "2026-12-28T07:01:00Z", phase: "delayed", itemFamilyId: "f3" })];
    const r = evaluateSense(events, NOW);
    expect(r.state).toBe("delayed_due");
    expect(r.nextCheckEarliest).toEqual(new Date("2026-12-28T15:00:00Z"));
  });

  it("accepts a delayed check at exactly +24h as d1", () => {
    const events = [...initial(), ev({ at: "2026-12-28T15:00:00Z", phase: "delayed", itemFamilyId: "f3" })];
    const r = evaluateSense(events, NOW);
    expect(r.state).toBe("delayed_due");
    expect(r.nextCheckEarliest).toEqual(new Date("2026-12-31T15:00:00Z"));
  });

  it("reports initial_evidence before 24h", () => {
    const r = evaluateSense(initial(), new Date("2026-12-27T20:00:00Z"));
    expect(r.state).toBe("initial_evidence");
    expect(r.nextCheckEarliest).toEqual(new Date("2026-12-28T15:00:00Z"));
  });

  it("verifies a full cycle regardless of input order", () => {
    const events = fullCycle();
    const a = evaluateSense(events, NOW);
    const b = evaluateSense([...events].reverse(), NOW);
    expect(a).toEqual({ state: "verified", everVerifiedValid: true, nextCheckEarliest: null });
    expect(b).toEqual(a);
  });

  it("ignores events submitted after now", () => {
    const r = evaluateSense(fullCycle(), new Date("2026-12-29T00:00:00Z"));
    expect(r.state).toBe("delayed_due");
  });

  it("requires d2 on a different local day and an unused family", () => {
    const d1 = at(SUN17, 24);
    const base = [...initial(), ev({ at: d1, phase: "delayed", itemFamilyId: "f3" })];
    const reused = evaluateSense([...base, ev({ at: at(d1, 72), phase: "delayed", itemFamilyId: "f3" })], NOW);
    expect(reused.state).toBe("delayed_due");
    const ok = evaluateSense([...base, ev({ at: at(d1, 72), phase: "delayed", itemFamilyId: "f9" })], NOW);
    expect(ok.state).toBe("verified");
  });

  it("needs both types in different families for initial", () => {
    const sameFamily = [
      ev({ at: SUN9, evidenceType: "recall", itemFamilyId: "f1" }),
      ev({ at: SUN17, evidenceType: "comprehension", itemFamilyId: "f1" }),
    ];
    expect(evaluateSense(sameFamily, NOW).state).toBe("learning");
    const sameType = [
      ev({ at: SUN9, evidenceType: "recall", itemFamilyId: "f1" }),
      ev({ at: SUN17, evidenceType: "recall", itemFamilyId: "f2" }),
    ];
    expect(evaluateSense(sameType, NOW).state).toBe("learning");
  });

  it("never lets guessed, aided or invalid-item evidence complete a step", () => {
    const events = [
      ev({ at: SUN9, evidenceType: "recall", itemFamilyId: "f1" }),
      ev({ at: SUN17, evidenceType: "comprehension", itemFamilyId: "f2", aided: true }),
      ev({ at: at(SUN17, 1), evidenceType: "comprehension", itemFamilyId: "f5", itemValid: false }),
    ];
    expect(evaluateSense(events, NOW).state).toBe("learning");
  });

  it("resets an incomplete cycle on a guessed correct answer", () => {
    const events = [
      ev({ at: SUN9, evidenceType: "recall", itemFamilyId: "f1" }),
      ev({ at: at(SUN9, 1), evidenceType: "comprehension", itemFamilyId: "f2", confidence: "guessed" }),
      ev({ at: at(SUN9, 2), evidenceType: "comprehension", itemFamilyId: "f6" }),
    ];
    // Reset after the first recall: the later comprehension alone is not enough.
    expect(evaluateSense(events, NOW).state).toBe("learning");
    const r = evaluateSense([...events.slice(0, 1), ...events.slice(2)], NOW);
    expect(r.state).toBe("delayed_due");
  });

  it("goes to relearning after a failure post-verification, then verifies again", () => {
    const verified = fullCycle();
    const failAt = at(SUN17, 24 + 72 + 24);
    const fail = ev({ at: failAt, phase: "delayed", outcome: "incorrect", confidence: null });
    const r = evaluateSense([...verified, fail], NOW);
    expect(r).toEqual({ state: "relearning", everVerifiedValid: true, nextCheckEarliest: null });

    const again = [
      ev({ at: at(failAt, 1), evidenceType: "recall", itemFamilyId: "g1" }),
      ev({ at: at(failAt, 2), evidenceType: "comprehension", itemFamilyId: "g2" }),
    ];
    const t0 = at(failAt, 2);
    const d1 = at(t0, 24);
    const d2 = at(d1, 72);
    const cycle2 = [
      ...again,
      ev({ at: d1, phase: "delayed", itemFamilyId: "g3" }),
      ev({ at: d2, phase: "delayed", itemFamilyId: "g4" }),
    ];
    expect(evaluateSense([...verified, fail, ...cycle2], new Date("2027-01-30T00:00:00Z")).state).toBe("verified");
    expect(evaluateSense([...verified, fail, ...again], NOW).state).toBe("delayed_due");
  });

  it("does not count evidence from an item later marked invalid", () => {
    const events = fullCycle().map((e, i) => (i === 3 ? { ...e, itemValid: false } : e));
    const r = evaluateSense(events, NOW);
    expect(r.everVerifiedValid).toBe(false);
    expect(r.state).toBe("delayed_due");
  });

  it.each(["pending", "uncertain", "invalid_item", "assisted"] as const)(
    "ignores %s outcomes",
    (outcome) => {
      const base = fullCycle().slice(0, 3);
      const noise = [
        ev({ at: at(SUN9, 3), outcome, confidence: null }),
        ev({ at: at(SUN17, 30), phase: "delayed", outcome, confidence: null, itemFamilyId: "z" }),
      ];
      expect(evaluateSense([...base, ...noise], NOW)).toEqual(evaluateSense(base, NOW));
    },
  );
});
