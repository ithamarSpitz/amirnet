import { describe, expect, it } from "vitest";
import type { EvidenceEvent } from "../core/mastery";
import type { DailyReport } from "./dailyReport";
import { buildProgress, buildSpellingProgress, TREND_DAYS, type ProgressDay } from "./progress";

const NOW = new Date("2027-03-01T10:00:00Z");

function report(o: Partial<DailyReport> = {}): DailyReport {
  return {
    hasDetail: true,
    studied: [],
    senses: [],
    independentRecall: { correct: 0, total: 0 },
    assessment: null,
    strengths: [],
    recurringErrors: { senses: [], skills: [] },
    needsPractice: [],
    practice: { correct: 0, total: 0, rounds: 0 },
    longTerm: [],
    ...o,
  };
}

function day(seq: number, o: Partial<ProgressDay> = {}): ProgressDay {
  return { seq, localDay: `2027-01-${String(seq).padStart(2, "0")}`, assessed: true, report: report(), ...o };
}

let n = 0;
function ev(senseId: string, hoursAgo: number, o: Partial<EvidenceEvent> = {}): EvidenceEvent {
  return {
    id: `e${n++}`,
    senseId,
    phase: "initial",
    evidenceType: "recall",
    outcome: "correct",
    confidence: "knew",
    aided: false,
    itemFamilyId: `f${n}`,
    itemValid: true,
    submittedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000),
    ...o,
  };
}

describe("buildProgress", () => {
  it("is empty and friendly with no learning days", () => {
    const p = buildProgress({ days: [], events: [], now: NOW });
    expect(p).toEqual({
      completedDays: 0,
      studied: [],
      confirmed: [],
      needReview: [],
      scores: [],
      trend: [],
      improvement: null,
      recurring: { senses: [], skills: [] },
      days: [],
    });
  });

  it("counts assessed days and distinct studied words", () => {
    const p = buildProgress({
      days: [
        day(1, { report: report({ studied: ["a", "b"] }) }),
        day(2, { assessed: false, report: report({ studied: ["b", "c"] }) }),
        day(3, { report: null }),
      ],
      events: [],
      now: NOW,
    });
    expect(p.completedDays).toBe(2);
    expect(p.studied).toEqual(["a", "b", "c"]);
    expect(p.days.map((d) => d.seq)).toEqual([3, 2, 1]);
  });

  it("confirms only verified senses and flags senses due for review", () => {
    const events = [
      // a: two initial kinds, a delayed check a day later, another 3+ days after that.
      ev("a", 24 * 10, { itemFamilyId: "fa1" }),
      ev("a", 24 * 10 - 1, { evidenceType: "comprehension", itemFamilyId: "fa1b" }),
      ev("a", 24 * 8, { phase: "delayed", itemFamilyId: "fa2" }),
      ev("a", 24 * 4, { phase: "delayed", itemFamilyId: "fa3" }),
      // b: initial evidence a week ago, delayed check overdue.
      ev("b", 24 * 7, { itemFamilyId: "fb1" }),
      ev("b", 24 * 7 - 1, { evidenceType: "comprehension", itemFamilyId: "fb2" }),
    ];
    const p = buildProgress({
      days: [day(1, { report: report({ studied: ["a", "b"] }) })],
      events,
      now: NOW,
    });
    expect(p.confirmed).toEqual(["a"]);
    expect(p.needReview).toEqual(["b"]);
  });

  it("lists assessment scores per assessed day and a trend over the last days", () => {
    const days = Array.from({ length: TREND_DAYS + 2 }, (_, i) =>
      day(i + 1, { report: report({ assessment: { correct: i, total: 10 } }) }),
    );
    days.push(day(20, { assessed: false, report: report({ assessment: { correct: 10, total: 10 } }) }));
    const p = buildProgress({ days, events: [], now: NOW });
    expect(p.scores).toHaveLength(TREND_DAYS + 2);
    expect(p.scores[1]).toEqual({ seq: 2, correct: 1, total: 10, percent: 10 });
    expect(p.trend.map((s) => s.seq)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(p.improvement).toBe(60);
  });

  it("has no improvement with a single score and ignores empty assessments", () => {
    const p = buildProgress({
      days: [
        day(1, { report: report({ assessment: { correct: 3, total: 4 } }) }),
        day(2, { report: report({ assessment: { correct: 0, total: 0 } }) }),
      ],
      events: [],
      now: NOW,
    });
    expect(p.scores).toHaveLength(1);
    expect(p.improvement).toBeNull();
  });

  it("aggregates recurring errors by the number of days they recurred in", () => {
    const p = buildProgress({
      days: [
        day(1, { report: report({ recurringErrors: { senses: ["x", "y"], skills: ["grammar"] } }) }),
        day(2, { report: report({ recurringErrors: { senses: ["y"], skills: ["grammar", "vocabulary"] } }) }),
        day(3, { report: report({ recurringErrors: { senses: ["y", "x"], skills: [] } }) }),
      ],
      events: [],
      now: NOW,
    });
    expect(p.recurring.senses).toEqual([
      { id: "y", days: 3 },
      { id: "x", days: 2 },
    ]);
    expect(p.recurring.skills).toEqual([
      { id: "grammar", days: 2 },
      { id: "vocabulary", days: 1 },
    ]);
  });
});

describe("buildSpellingProgress", () => {
  const st = (category: string, status: string, o: Record<string, unknown> = {}) =>
    ({
      category,
      status,
      trend: { kind: "steady", before: null, after: null },
      series: [],
      transfer: [],
      resolvedSeq: null,
      practiceSeq: null,
      ...o,
    }) as never;

  it("gives one row per shown category with percentages (last 7 days with attempts) and transfer", () => {
    const series = Array.from({ length: 9 }, (_, i) => ({ seq: i + 1, errors: i === 3 ? 1 : i, attempts: i === 2 ? 0 : 10 }));
    const rows = buildSpellingProgress([
      st("vowel", "possible"),
      st("ie_ei", "none"),
      st("double_missing", "practising", {
        trend: { kind: "decreasing", before: 0.5, after: 0.1 },
        series,
        transfer: ["applied", "not_applied", "applied"],
      }),
      st("phonetic", "resolved"),
      st("silent_letter", "supported", { transfer: [] }),
    ]);
    expect(rows.map((r) => [r.category, r.status])).toEqual([
      ["double_missing", "practising"],
      ["phonetic", "resolved"],
      ["silent_letter", "supported"],
    ]);
    const dm = rows.find((r) => r.category === "double_missing")!;
    expect(dm.verdict).toBe("decreasing");
    expect(dm.rates).toEqual([10, 10, 40, 50, 60, 70, 80]);
    expect(dm.transfer).toEqual({ applied: 2, total: 3 });
    expect(rows.find((r) => r.category === "silent_letter")!.transfer).toBeNull();
  });

  it("is empty when no category is shown", () => {
    expect(buildSpellingProgress([st("vowel", "possible"), st("ie_ei", "none")])).toEqual([]);
  });
});
