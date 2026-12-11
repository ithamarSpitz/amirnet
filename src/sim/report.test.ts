import { describe, expect, it } from "vitest";
import { errorAnalysis, formatRatio, readinessSummary, type SessionInput } from "./report";

function keys(o: unknown, out: string[] = []): string[] {
  if (Array.isArray(o)) o.forEach((x) => keys(x, out));
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      out.push(k);
      keys(v, out);
    }
  }
  return out;
}

describe("errorAnalysis", () => {
  const qs = ["q1", "q2", "q3", "q4", "q5", "q6"].map((id) => ({ id, answer: 1 }));
  const section = { position: 1, type: "sentence_completion", level: 2, questions: qs };
  it("spec example", () => {
    const r = errorAnalysis({
      sections: [section],
      answers: { q1: 1, q2: 1, q3: 1, q4: 0, q5: null },
    });
    const s = r.sections[0]!;
    expect(s.branching).toEqual({ num: 3, den: 6 });
    expect(s.conditional).toEqual({ num: 3, den: 4 });
    expect([s.correct, s.wrong, s.unanswered]).toEqual([3, 1, 2]);
    expect(r.byTypeLevel[0]).toMatchObject({ type: "sentence_completion", level: 2 });
    expect(r.wrongItems).toEqual([
      { questionId: "q4", chosen: 0, answer: 1 },
      { questionId: "q5", chosen: null, answer: 1 },
      { questionId: "q6", chosen: null, answer: 1 },
    ]);
  });
  it("nothing answered -> conditional null", () => {
    const r = errorAnalysis({ sections: [section], answers: {} });
    expect(r.sections[0]!.conditional).toBeNull();
    expect(r.sections[0]!.branching).toEqual({ num: 0, den: 6 });
  });
  it("merges same type and level", () => {
    const r = errorAnalysis({
      sections: [section, { ...section, position: 2, questions: [{ id: "z", answer: 0 }] }],
      answers: { z: 0 },
    });
    expect(r.byTypeLevel).toHaveLength(1);
    expect(r.byTypeLevel[0]!.allocated).toBe(7);
  });
});

const sess = (id: string, over: Partial<SessionInput> = {}): SessionInput => ({
  sessionId: id,
  mode: "readiness",
  status: "finished",
  disqualified: [],
  closedPositions: 6,
  sections: [{ type: "reading", level: 2, allocated: 5, correct: 3, answered: 4 }],
  ...over,
});

describe("readinessSummary", () => {
  it("counts only valid and lists invalid with reasons", () => {
    const r = readinessSummary([
      sess("a"),
      sess("b"),
      sess("c", { mode: "practice", status: "active", closedPositions: 2, disqualified: ["pause"] }),
    ]);
    expect(r.validCount).toBe(2);
    expect(r.enoughData).toBe(false);
    expect(r.byType.reading).toEqual({ allocated: 10, correct: 6, answered: 8 });
    expect(r.byTypeLevel).toEqual([{ type: "reading", level: 2, allocated: 10, correct: 6, answered: 8 }]);
    expect(r.invalid).toEqual([
      { sessionId: "c", reasons: ["pause", "practice_mode", "not_finished", "incomplete"] },
    ]);
  });
  it("enough at 3", () => {
    expect(readinessSummary([sess("a"), sess("b"), sess("c")]).enoughData).toBe(true);
  });
  it("no percent/score keys", () => {
    const r = readinessSummary([sess("a"), sess("x", { mode: "practice" })]);
    const e = errorAnalysis({ sections: [], answers: {} });
    expect(keys([r, e]).filter((k) => /percent|score/i.test(k))).toEqual([]);
  });
});

describe("formatRatio", () => {
  it("formats", () => {
    expect(formatRatio({ num: 3, den: 6 })).toBe("3/6");
    expect(formatRatio({ num: 0, den: 0 })).toBeNull();
    expect(formatRatio(null)).toBeNull();
  });
});
