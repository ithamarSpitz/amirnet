import { describe, expect, it } from "vitest";
import type {
  PlanAttempt,
  SpellingErrorCount,
  SpellingErrorRow,
  SpellingErrors,
  SpellingSource,
} from "../data/learningStore";
import { analyseSpelling, type SpellingDay } from "./spellingPatterns";

const CAT = "double_missing";
const lemmaOf = (id: string) => (id === "plain" ? "cat" : "committee");

function att(seq: number, over: Partial<PlanAttempt> = {}): PlanAttempt {
  return {
    opportunityId: `o${seq}-${Math.random()}`,
    taskSlotId: `p${seq}:recall:a|x`,
    itemId: "r1",
    familyId: "f",
    senseIds: ["a"],
    evidenceType: "recall",
    phase: "initial",
    outcome: "correct",
    confidence: null,
    aided: false,
    submittedAt: new Date(2027, 0, seq),
    ...over,
  };
}

function day(seq: number, attempts = 4, over: Partial<SpellingDay> = {}): SpellingDay {
  return {
    planId: `p${seq}`,
    seq,
    tasks: [],
    attempts: Array.from({ length: attempts }, () => att(seq)),
    ...over,
  };
}

function row(seq: number, senseId: string, over: Partial<SpellingErrorRow> = {}): SpellingErrorRow {
  return {
    opportunityId: `r${seq}${senseId}${Math.random()}`,
    senseId,
    planId: `p${seq}`,
    localDay: `2027-01-${seq}`,
    source: "study",
    aided: false,
    categories: [CAT],
    typo: false,
    ...over,
  };
}

function count(seq: number, n: number, over: Partial<SpellingErrorCount> = {}): SpellingErrorCount {
  return { planId: `p${seq}`, source: "study", aided: false, typo: false, category: CAT, n, ...over };
}

function run(days: SpellingDay[], errors: Partial<SpellingErrors>, currentSeq?: number) {
  const out = analyseSpelling({
    errors: { recent: errors.recent ?? [], counts: errors.counts ?? [] },
    days,
    lemmaOf,
    currentSeq: currentSeq ?? days[days.length - 1]?.seq ?? 0,
  });
  return out.find((p) => p.category === CAT)!;
}

const days = (n: number, attempts = 4) => Array.from({ length: n }, (_, i) => day(i + 1, attempts));

describe("analyseSpelling hypotheses", () => {
  it("returns one status per pattern category, none without rows", () => {
    const all = analyseSpelling({ errors: { recent: [], counts: [] }, days: days(2), lemmaOf, currentSeq: 2 });
    expect(all).toHaveLength(8);
    expect(all.every((p) => p.status === "none")).toBe(true);
  });

  it("one row is only possible", () => {
    expect(run(days(3), { recent: [row(1, "a")] }).status).toBe("possible");
  });

  it("three rows on one sense stay possible", () => {
    const recent = [row(1, "a"), row(2, "a"), row(3, "a")];
    expect(run(days(3), { recent }).status).toBe("possible");
  });

  it("three rows on one learning day stay possible", () => {
    const recent = [row(1, "a"), row(1, "b"), row(1, "c")];
    expect(run(days(3), { recent }).status).toBe("possible");
  });

  it("typo, practice, transfer and unknown-category rows never count", () => {
    const recent = [
      row(1, "a", { typo: true }),
      row(2, "b", { typo: true }),
      row(3, "c", { source: "spell_practice" as SpellingSource }),
      row(3, "d", { source: "spell_transfer" as SpellingSource }),
      row(2, "e", { categories: ["not_a_category"] }),
    ];
    expect(run(days(3), { recent }).status).toBe("none");
  });

  it("three rows over two senses and two days are supported", () => {
    const recent = [row(1, "a"), row(1, "b"), row(2, "a")];
    expect(run(days(3), { recent }).status).toBe("supported");
  });

  it("folded counts are not hypothesis evidence", () => {
    const counts = [count(1, 2), count(2, 2), count(3, 2)];
    expect(run(days(3), { counts }).status).toBe("none");
  });

  it("is practising once a practice of the category finished", () => {
    const d = days(4);
    d[2] = day(3, 4, { tasks: [{ taskId: `spell:${CAT}:s1`, status: "done" }] });
    const recent = [row(1, "a"), row(1, "b"), row(2, "a")];
    const out = run(d, { recent });
    expect(out.status).toBe("practising");
    expect(out.practiceSeq).toBe(3);
  });

  it("a pending practice is not a finished one", () => {
    const d = days(3);
    d[2] = day(3, 4, { tasks: [{ taskId: `spell:${CAT}:s1`, status: "pending" }] });
    const recent = [row(1, "a"), row(1, "b"), row(2, "a")];
    expect(run(d, { recent }).status).toBe("supported");
  });
});

function resolvable(currentSeq: number, extraRows: SpellingErrorRow[] = []) {
  const d = days(8);
  d[3] = day(4, 4, { tasks: [{ taskId: `spell:${CAT}:s1`, status: "done" }] });
  d[5] = day(6, 4, {
    attempts: [
      ...Array.from({ length: 4 }, () => att(6)),
      att(6, { itemId: `gen:spell-transfer:${CAT}:a`, outcome: "correct" }),
      att(6, { itemId: `gen:spell-transfer:${CAT}:b`, outcome: "correct" }),
    ],
  });
  const recent = [row(1, "a"), row(2, "b"), row(3, "c"), ...extraRows];
  return run(d, { recent }, currentSeq);
}

describe("analyseSpelling resolution", () => {
  it("is practising before the conditions hold", () => {
    const out = resolvable(5);
    expect(out.status).toBe("practising");
    expect(out.resolvedSeq).toBeNull();
  });

  it("finds the resolution day by replay, whatever the current day", () => {
    expect(resolvable(6).resolvedSeq).toBe(6);
    const later = resolvable(8);
    expect(later.resolvedSeq).toBe(6);
    expect(later.status).toBe("resolved");
  });

  it("needs the last two transfer results to be applied", () => {
    const d = days(8);
    d[3] = day(4, 4, { tasks: [{ taskId: `spell:${CAT}:s1`, status: "done" }] });
    d[5] = day(6, 4, {
      attempts: [
        ...Array.from({ length: 4 }, () => att(6)),
        att(6, { itemId: `gen:spell-transfer:${CAT}:a`, outcome: "correct" }),
        att(6, { itemId: `gen:spell-transfer:${CAT}:b`, outcome: "incorrect" }),
      ],
    });
    const recent = [
      row(1, "a"),
      row(2, "b"),
      row(3, "c"),
      row(6, "b", { source: "spell_transfer" as SpellingSource }),
    ];
    expect(run(d, { recent }).status).toBe("practising");
  });

  it("stays resolved with fewer than three new rows", () => {
    const out = resolvable(8, [row(7, "a"), row(8, "b")]);
    expect(out.status).toBe("resolved");
  });

  it("three new rows on later days, over two senses and days, re-open it", () => {
    const out = resolvable(8, [row(7, "a"), row(8, "b"), row(8, "c")]);
    expect(out.status).toBe("supported");
    expect(out.resolvedSeq).toBe(6);
  });

  it("three new rows on one sense do not re-open it", () => {
    const out = resolvable(8, [row(7, "a"), row(8, "a"), row(8, "a")]);
    expect(out.status).toBe("resolved");
  });
});

describe("analyseSpelling trend", () => {
  const withErrors = (n: number, attempts: number, errorsByDay: number[], over: Partial<SpellingDay>[] = []) => {
    const d = Array.from({ length: n }, (_, i) => day(i + 1, attempts, over[i] ?? {}));
    const counts = errorsByDay.flatMap((e, i) => (e > 0 ? [count(i + 1, e)] : []));
    return { d, counts };
  };

  it("is decreasing without a practice day", () => {
    const { d, counts } = withErrors(4, 4, [2, 2, 0, 1]);
    const out = run(d, { counts });
    expect(out.trend.kind).toBe("decreasing");
    expect(out.trend.before).toBeCloseTo(0.5);
    expect(out.trend.after).toBeCloseTo(0.125);
  });

  it("is increasing", () => {
    const { d, counts } = withErrors(4, 4, [1, 0, 2, 2]);
    expect(run(d, { counts }).trend.kind).toBe("increasing");
  });

  it("is steady", () => {
    const { d, counts } = withErrors(4, 4, [1, 1, 1, 1]);
    expect(run(d, { counts }).trend.kind).toBe("steady");
  });

  it("is insufficient with fewer than six attempts on a side", () => {
    const { d, counts } = withErrors(4, 2, [1, 1, 0, 0]);
    expect(run(d, { counts }).trend.kind).toBe("insufficient");
  });

  it("puts the middle day of an odd count in the first half", () => {
    const { d, counts } = withErrors(3, 6, [3, 3, 1]);
    const out = run(d, { counts });
    expect(out.trend.before).toBeCloseTo(0.5);
    expect(out.trend.after).toBeCloseTo(1 / 6);
    expect(out.trend.kind).toBe("decreasing");
  });

  it("splits at the first practice day when there is one", () => {
    const { d, counts } = withErrors(6, 4, [2, 2, 2, 0, 1, 0], [{}, {}, { tasks: [{ taskId: `spell:${CAT}:s`, status: "done" }] }]);
    const out = run(d, { counts });
    expect(out.trend.before).toBeCloseTo(0.5);
    expect(out.trend.after).toBeCloseTo(1 / 12);
    expect(out.trend.kind).toBe("decreasing");
  });

  it("uses only the 14 learning days up to the practice day as 'before'", () => {
    const over: Partial<SpellingDay>[] = [];
    over[14] = { tasks: [{ taskId: `spell:${CAT}:s`, status: "done" }] };
    const errors = Array<number>(20).fill(0);
    errors[0] = 10;
    errors[1] = 2;
    const { d, counts } = withErrors(20, 4, errors, over);
    const out = run(d, { counts });
    expect(out.practiceSeq).toBe(15);
    expect(out.trend.before).toBeCloseTo(2 / 56);
  });

  it("counts folded counts and recent rows alike", () => {
    const d = days(4);
    const viaRows = run(d, { recent: [row(1, "a"), row(1, "b"), row(2, "a"), row(2, "b")] });
    const viaCounts = run(d, { counts: [count(1, 2), count(2, 2)] });
    expect(viaRows.series).toEqual(viaCounts.series);
    expect(viaCounts.series.map((p) => p.errors)).toEqual([2, 2, 0, 0]);
  });

  it("does not count aided, practice, typo or transfer errors", () => {
    const d = days(2);
    const recent = [
      row(1, "a", { aided: true }),
      row(1, "a", { source: "spell_practice" as SpellingSource }),
      row(1, "a", { typo: true }),
      row(1, "a", { source: "spell_transfer" as SpellingSource }),
      row(2, "a"),
    ];
    const counts = [count(1, 5, { aided: true }), count(1, 5, { source: "spell_practice" as SpellingSource }), count(2, 5, { typo: true })];
    expect(run(d, { recent, counts }).series.map((p) => p.errors)).toEqual([0, 1]);
  });

  it("counts only applicable, unaided, typed recall attempts as attempts", () => {
    const d = [
      day(1, 0, {
        attempts: [
          att(1),
          att(1, { outcome: "incorrect" }),
          att(1, { aided: true }),
          att(1, { evidenceType: "comprehension" }),
          att(1, { itemId: `gen:spell-practice:${CAT}:a` }),
          att(1, { itemId: `gen:spell-transfer:${CAT}:a` }),
          att(1, { senseIds: ["plain"] }),
        ],
      }),
    ];
    expect(run(d, {}).series).toEqual([{ seq: 1, errors: 0, attempts: 2 }]);
  });
});

describe("analyseSpelling transfer", () => {
  const T = (s: string) => `gen:spell-transfer:${CAT}:${s}`;
  const d = [
    day(1, 0, {
      attempts: [
        att(1, { itemId: T("a"), outcome: "correct" }),
        att(1, { itemId: T("b"), outcome: "incorrect" }),
        att(1, { itemId: T("c"), outcome: "incorrect" }),
        att(1, { itemId: T("d"), outcome: "incorrect" }),
      ],
    }),
  ];
  const tr = (over: Partial<SpellingErrorRow>) => row(1, "b", { source: "spell_transfer" as SpellingSource, ...over });

  it("derives applied, not applied and unrelated from recent rows", () => {
    const recent = [tr({}), tr({ categories: ["other"] })];
    // b: not applied; c: wrong in another way (applied); d: no row (unrelated, excluded)
    expect(run(d, { recent }).transfer).toEqual(["applied", "applied", "not_applied"]);
  });

  it("gives the same result when the rows are folded into counts", () => {
    const tc = (over: Partial<SpellingErrorCount>) => count(1, 1, { source: "spell_transfer" as SpellingSource, ...over });
    const counts = [tc({}), tc({ category: "other" }), tc({ category: "all", n: 2 })];
    expect(run(d, { counts }).transfer).toEqual(["applied", "applied", "not_applied"]);
  });

  it("is empty without transfer attempts", () => {
    expect(run(days(2), {}).transfer).toEqual([]);
  });
});
