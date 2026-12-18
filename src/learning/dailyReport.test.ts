import { describe, expect, it } from "vitest";
import type { EvidenceEvent } from "../core/mastery";
import type { PlanAttempt } from "../data/learningStore";
import { buildDailyReport, buildGamesPart, buildSpellingPart, parseSlot } from "./dailyReport";

const P = "plan-1";
const NOW = new Date("2027-01-10T20:00:00Z");

let n = 0;
function att(
  task: string,
  itemId: string,
  senseIds: string[],
  o: Partial<PlanAttempt> = {},
): PlanAttempt {
  return {
    opportunityId: `opp-${itemId}-${n}`,
    taskSlotId: `${P}:${task}|${itemId}`,
    itemId,
    familyId: `fam-${itemId}`,
    senseIds,
    evidenceType: "recall",
    phase: "practice",
    outcome: "correct",
    confidence: "knew",
    aided: false,
    submittedAt: new Date(NOW.getTime() + n++ * 1000),
    ...o,
  };
}

const taskIds = ["learn:a", "learn:b", "learn:c", "recall:a", "recall:b", "assess"];

const attempts: PlanAttempt[] = [
  // Learn tasks: a comprehension and a typed practice each.
  att("learn:a", "ex-a-c", ["a"], { evidenceType: "comprehension", phase: "initial" }),
  att("learn:a", "ex-a-t", ["a"]),
  att("learn:b", "ex-b-c", ["b"], { evidenceType: "comprehension", phase: "initial", outcome: "incorrect" }),
  att("learn:b", "ex-b-t", ["b"], { outcome: "incorrect" }),
  att("learn:c", "ex-c-c", ["c"], { evidenceType: "comprehension", phase: "initial" }),
  att("learn:c", "ex-c-t", ["c"]),
  // Same-day recall: a correct, b aided.
  att("recall:a", "gen:recall:a", ["a"], { phase: "initial" }),
  att("recall:b", "gen:recall:b", ["b"], { phase: "initial", aided: true }),
  // Assessment: a correct, b wrong, c correct (comprehension).
  att("assess", "gen:cloze:a", ["a"]),
  att("assess", "gen:cloze:b", ["b"], { outcome: "incorrect" }),
  att("assess", "gen:gloss:c", ["c"], { evidenceType: "comprehension" }),
  // Practice rounds do not count towards anything but their own line.
  att("practice1", "ex-b-t2", ["b"]),
  att("practice1", "ex-c-t2", ["c"], { outcome: "incorrect" }),
];

const skills: Record<string, string> = {
  "ex-b-c": "grammar",
  "ex-b-t": "vocabulary",
  "gen:cloze:b": "vocabulary",
  "ex-c-t2": "grammar",
};

function report(extra: Partial<Parameters<typeof buildDailyReport>[0]> = {}) {
  return buildDailyReport({
    planId: P,
    taskIds,
    attempts,
    events: [],
    now: NOW,
    skillOf: (id) => skills[id] ?? null,
    ...extra,
  });
}

describe("parseSlot", () => {
  it("classifies slots and ignores other plans", () => {
    expect(parseSlot(P, `${P}:learn:a|ex-a-c`)).toEqual({ task: "learn:a", kind: "task", round: 0 });
    expect(parseSlot(P, `${P}:recall:a|gen:recall:a`)?.kind).toBe("recall");
    expect(parseSlot(P, `${P}:assess|gen:cloze:a`)?.kind).toBe("assessment");
    expect(parseSlot(P, `${P}:practice3|gen:cloze:a`)).toEqual({ task: "practice3", kind: "practice", round: 3 });
    expect(parseSlot(P, "other:assess|x")).toBeNull();
  });
});

describe("buildDailyReport", () => {
  it("computes every field from the day's attempts", () => {
    const r = report();
    expect(r.hasDetail).toBe(true);
    expect(r.studied).toEqual(["a", "b", "c"]);
    // Typed items of the recall and the assessment: a, b(aided), a, b(wrong) -> 2 of 4 unaided and right.
    expect(r.independentRecall).toEqual({ correct: 2, total: 4 });
    expect(r.assessment).toEqual({ correct: 2, total: 3 });
    expect(r.strengths).toEqual(["a", "c"]);
    expect(r.needsPractice).toEqual(["b"]);
    expect(r.practice).toEqual({ correct: 1, total: 2, rounds: 1 });
  });

  it("keeps practice-round answers out of strengths, errors and the score", () => {
    const r = report();
    // c's wrong practice answer does not remove it from the strengths.
    expect(r.strengths).toContain("c");
    expect(r.assessment?.total).toBe(3);
    expect(r.recurringErrors.senses).not.toContain("c");
  });

  it("flags recurring errors only from two wrong answers", () => {
    const r = report();
    // b: wrong in learn (x2), assessment -> 4 wrong; a, c: none.
    expect(r.recurringErrors.senses).toEqual(["b"]);
    // vocabulary: ex-b-t and gen:cloze:b; grammar: ex-b-c only (once).
    expect(r.recurringErrors.skills).toEqual(["vocabulary"]);
    const one = report({ attempts: attempts.filter((a) => a.itemId !== "ex-b-t" && a.itemId !== "ex-b-c") });
    expect(one.recurringErrors.senses).toEqual([]);
    expect(one.recurringErrors.skills).toEqual([]);
  });

  it("shows no assessment score for a day without assessment attempts", () => {
    const r = report({ attempts: attempts.filter((a) => !a.taskSlotId.includes(":assess|")) });
    expect(r.assessment).toBeNull();
  });

  it("reports no detail for a day with no plan-prefixed attempts", () => {
    const r = report({ attempts: [] });
    expect(r.hasDetail).toBe(false);
    expect(r.practice).toEqual({ correct: 0, total: 0, rounds: 0 });
  });

  it("keeps same-day results apart from long-term status", () => {
    const r = report();
    expect(r.longTerm.map((l) => [l.senseId, l.confirmed])).toEqual([
      ["a", false],
      ["b", false],
      ["c", false],
    ]);
    const ev = (senseId: string, id: string, hours: number, phase: "initial" | "delayed", type: "recall" | "comprehension", fam: string): EvidenceEvent => ({
      id,
      senseId,
      phase,
      evidenceType: type,
      outcome: "correct",
      confidence: "knew",
      aided: false,
      itemFamilyId: fam,
      itemValid: true,
      submittedAt: new Date(NOW.getTime() - hours * 3_600_000),
    });
    // Verified over three separate checks; the same-day correct answers alone never did that.
    const events = [
      ev("a", "1", 200, "initial", "comprehension", "f1"),
      ev("a", "2", 199, "initial", "recall", "f2"),
      ev("a", "3", 150, "delayed", "recall", "f3"),
      ev("a", "4", 50, "delayed", "recall", "f4"),
    ];
    const v = report({ events });
    expect(v.longTerm.find((l) => l.senseId === "a")).toMatchObject({ state: "verified", confirmed: true });
    expect(v.longTerm.find((l) => l.senseId === "b")?.confirmed).toBe(false);
    expect(v.strengths).toEqual(["a", "c"]);
  });
});

describe("spelling slots", () => {
  const spellAtt = [
    att("spell:double_missing:1", "gen:spell-practice:double_missing:x", ["a"]),
    att("spell:double_missing:1", "gen:spell-practice:double_missing:y", ["b"], { outcome: "incorrect" }),
    att("transfer:double_missing:1", "gen:spell-transfer:double_missing:z", ["c"], { outcome: "incorrect" }),
    att("transfer:double_missing:1", "gen:spell-transfer:double_missing:w", ["a"]),
  ];

  it("classifies spell: and transfer: as spelling", () => {
    expect(parseSlot(P, `${P}:spell:double_missing:1|x`)?.kind).toBe("spelling");
    expect(parseSlot(P, `${P}:transfer:ie_ei:2|x`)?.kind).toBe("spelling");
  });

  it("excludes spelling slots from the existing tallies and lists", () => {
    const base = buildDailyReport({ planId: P, taskIds, attempts, events: [], now: NOW, skillOf: (i) => skills[i] ?? null });
    const withSpell = buildDailyReport({
      planId: P,
      taskIds,
      attempts: [...attempts, ...spellAtt],
      events: [],
      now: NOW,
      skillOf: (i) => skills[i] ?? null,
    });
    expect(withSpell).toEqual(base);
  });

  it("lists only supported-or-later categories with an error that day, with practice and transfer", () => {
    const status = (category: string, st: string) => ({ category, status: st, transfer: [], series: [] }) as never;
    const row = (category: string, planId = P) => ({
      opportunityId: `o-${category}-${planId}`,
      senseId: "a",
      planId,
      localDay: "2027-01-10",
      source: "study" as const,
      aided: false,
      categories: [category],
      typo: false,
    });
    const part = buildSpellingPart({
      planId: P,
      attempts: spellAtt,
      errors: {
        recent: [
          row("double_missing"),
          row("double_missing"),
          row("ie_ei"),
          row("vowel", "other"),
          { ...row("double_missing"), source: "spell_transfer" },
        ],
        counts: [{ planId: P, source: "study", aided: false, typo: false, category: "silent_letter", n: 3 }],
      },
      statuses: [
        status("double_missing", "practising"),
        status("ie_ei", "possible"),
        status("vowel", "supported"),
        status("silent_letter", "resolved"),
      ],
    });
    expect(part.hasSlots).toBe(true);
    expect(part.rows).toEqual([
      { category: "double_missing", errors: 3 },
      { category: "silent_letter", errors: 3 },
    ]);
    expect(part.practice).toEqual({ correct: 1, total: 2 });
    expect(part.transfer).toEqual({ applied: 1, counted: 2 });
  });
});

describe("game slots", () => {
  const gameId = "game:order:a+b";
  const withGames = [
    ...attempts,
    att(gameId, "gen:game:order:a", ["a"], { evidenceType: "comprehension", outcome: "incorrect" }),
    att(gameId, "gen:game:order:b", ["b"], { evidenceType: "comprehension", outcome: "incorrect" }),
    att("game:tiles:a+b+c", "gen:game:tiles:c", ["c"], { evidenceType: "comprehension" }),
  ];
  it("parses a game slot", () => {
    expect(parseSlot(P, `${P}:${gameId}|x`)).toEqual({ task: gameId, kind: "game", round: 0 });
  });
  it("keeps games out of the study tallies and recurring lists", () => {
    const base = buildDailyReport({ planId: P, taskIds, attempts, events: [], now: NOW, skillOf: (id) => skills[id] ?? null });
    const withG = buildDailyReport({
      planId: P,
      taskIds: [...taskIds, gameId],
      attempts: withGames,
      events: [],
      now: NOW,
      skillOf: (id) => skills[id] ?? "grammar",
    });
    expect(withG).toEqual(base);
  });
  it("counts games played and first checks right", () => {
    expect(buildGamesPart({ planId: P, attempts: withGames })).toEqual({ played: 2, checks: { correct: 1, total: 3 } });
    expect(buildGamesPart({ planId: P, attempts })).toEqual({ played: 0, checks: { correct: 0, total: 0 } });
  });
});
