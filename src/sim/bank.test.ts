import { describe, expect, it } from "vitest";
import {
  bankProblems,
  inventoryProblems,
  loadSimBank,
  type SimBankFile,
  type SimBankHebrew,
  type SimQuestion,
  type SimSection,
  type SimSectionType,
} from "./bank";
import { hasFreshInventory } from "./engine";

const COUNTS: Record<SimSectionType, number> = {
  sentence_completion: 4,
  reading: 5,
  restatement: 3,
};

function words(n: number): string {
  return Array.from(
    { length: n },
    (_, i) => `word${String.fromCharCode(97 + (i % 26))}`,
  ).join(" ");
}

function makeBank(
  bankId = "bank-a",
  version = 1,
  status: SimBankFile["review_status"] = "passed",
) {
  const sections: SimSection[] = [];
  const explanations: Record<string, string> = {};
  const specs: [SimSectionType, number][] = [];
  for (const level of [1, 2, 3]) {
    for (let i = 0; i < 3; i += 1) specs.push(["sentence_completion", level]);
    specs.push(["reading", level]);
    for (let i = 0; i < 2; i += 1) specs.push(["restatement", level]);
  }
  specs.forEach(([type, level], n) => {
    const questions: SimQuestion[] = Array.from(
      { length: COUNTS[type] },
      (_, k) => {
        const id = `sim-q-${n}-${k}`;
        explanations[id] = `explanation ${id}`;
        return {
          id,
          stem:
            type === "sentence_completion"
              ? `Synthetic stem ${n} ${k} has a ____ here.`
              : `Synthetic stem ${n} ${k}?`,
          options: ["alpha", "beta", "gamma", "delta"],
          answer: k % 4,
        };
      },
    );
    sections.push({
      id: `sim-s-${n}`,
      type,
      level: level as 1 | 2 | 3,
      version: 1,
      passage: type === "reading" ? words(150) : null,
      questions,
    });
  });
  const bank: SimBankFile = {
    bankId,
    version,
    review_status: status,
    sections,
  };
  const he: SimBankHebrew = { bankId, explanations };
  return { bank, he };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function expectProblem(
  mutate: (b: SimBankFile, h: SimBankHebrew) => void,
  text: string,
  practice: string[] = [],
) {
  const { bank, he } = clone(makeBank());
  mutate(bank, he);
  const problems = bankProblems(bank, he, practice);
  expect(
    problems.some((p) => p.includes(text)),
    `${text} in ${JSON.stringify(problems)}`,
  ).toBe(true);
}

const sc = (b: SimBankFile) =>
  b.sections.find((s) => s.type === "sentence_completion")!;
const reading = (b: SimBankFile) =>
  b.sections.find((s) => s.type === "reading")!;

describe("bankProblems", () => {
  it("accepts a valid fixture and its inventory", () => {
    const { bank, he } = makeBank();
    expect(bankProblems(bank, he, [])).toEqual([]);
    expect(inventoryProblems(bank)).toEqual([]);
  });

  it("reports each broken rule", () => {
    expectProblem((_b, h) => (h.bankId = "other"), "does not match");
    expectProblem(
      (b) => (b.sections[1]!.id = b.sections[0]!.id),
      "Duplicate id",
    );
    expectProblem((b) => (sc(b).id = "x-1"), 'must start with "sim-"');
    expectProblem(
      (b) => (sc(b).questions[1]!.id = sc(b).questions[0]!.id),
      "Duplicate id",
    );
    expectProblem(
      (b) => (sc(b).questions[0]!.id = "q-1"),
      'must start with "sim-"',
    );
    expectProblem((b) => sc(b).questions.pop(), "needs 4");
    expectProblem((b) => (reading(b).passage = words(50)), "needs 120 to 300");
    expectProblem((b) => (reading(b).passage = words(400)), "needs 120 to 300");
    expectProblem((b) => (reading(b).passage = null), "reading passage");
    expectProblem((b) => (sc(b).passage = "text"), "passage null");
    expectProblem(
      (b) => sc(b).questions[0]!.options.pop(),
      "exactly 4 options",
    );
    expectProblem(
      (b) => (sc(b).questions[0]!.options[0] = "  "),
      "empty option",
    );
    expectProblem(
      (b) => (sc(b).questions[0]!.options[1] = " ALPHA "),
      "duplicate options",
    );
    expectProblem((b) => (sc(b).questions[0]!.answer = 4), "0 to 3");
    expectProblem((b) => (sc(b).questions[0]!.answer = 1.5), "0 to 3");
    expectProblem(
      (b) => (sc(b).questions[0]!.stem = "No blank here."),
      "one blank",
    );
    expectProblem(
      (b) => (sc(b).questions[0]!.stem = "A ____ and ____ here."),
      "one blank",
    );
    expectProblem(
      (b) => (sc(b).questions[0]!.stem = "A _____ here."),
      "one blank",
    );
    expectProblem(
      (_b, h) => delete h.explanations["sim-q-0-0"],
      "no Hebrew explanation",
    );
    expectProblem(
      (_b, h) => (h.explanations["sim-q-0-0"] = " "),
      "no Hebrew explanation",
    );
    expectProblem((_b, h) => (h.explanations["sim-extra"] = "x"), "extra key");
    expectProblem(
      (b) => ((b as { review_status: string }).review_status = "bogus"),
      "review_status",
    );
    expectProblem((b) => (b.version = 0), "version");
    expectProblem((b) => (sc(b).version = 1.5), "version");
  });

  it("reports stems and passages that repeat practice texts", () => {
    expectProblem(
      (b) => (sc(b).questions[0]!.stem = "The  cat sat on a ____ ."),
      "repeats a practice text",
      ["the cat sat on a ____"],
    );
    expectProblem(
      (b) => (reading(b).passage = "Hello, World   again"),
      "repeats a practice text",
      ["hello world again!"].concat([]),
    );
  });

  it("does not throw on malformed shapes", () => {
    expect(
      bankProblems(null as unknown as SimBankFile, undefined, []).length,
    ).toBeGreaterThan(0);
    expect(
      bankProblems({ sections: 3 } as unknown as SimBankFile, undefined, [])
        .length,
    ).toBeGreaterThan(0);
    const { bank, he } = clone(makeBank());
    (bank.sections as unknown[])[0] = 5;
    expect(bankProblems(bank, he, []).length).toBeGreaterThan(0);
  });
});

describe("inventoryProblems", () => {
  it("reports a missing section", () => {
    const { bank } = makeBank();
    bank.sections = bank.sections.filter(
      (s) => !(s.level === 2 && s.type === "reading"),
    );
    expect(
      inventoryProblems(bank).some(
        (p) => p.includes("Level 2") && p.includes("reading"),
      ),
    ).toBe(true);
    bank.sections = bank.sections.filter(
      (s) => !(s.level === 1 && s.type === "restatement"),
    );
    expect(
      inventoryProblems(bank).some(
        (p) => p.includes("Level 1") && p.includes("restatement"),
      ),
    ).toBe(true);
    bank.sections = bank.sections.filter(
      (s) => !(s.level === 3 && s.type === "sentence_completion"),
    );
    expect(
      inventoryProblems(bank).some(
        (p) => p.includes("Level 3") && p.includes("sentence_completion"),
      ),
    ).toBe(true);
  });
});

function files(...entries: ReturnType<typeof makeBank>[]) {
  return {
    banks: Object.fromEntries(
      entries.map((e) => [
        `../../content/simulations/${e.bank.bankId}.json`,
        e.bank,
      ]),
    ),
    hebrew: Object.fromEntries(
      entries.map((e) => [
        `../../content/simulations/he/${e.he.bankId}.json`,
        e.he,
      ]),
    ),
  };
}

describe("loadSimBank", () => {
  it("returns null with no files", () => {
    expect(loadSimBank({ files: { banks: {}, hebrew: {} } })).toBeNull();
  });

  it("skips a malformed bank without throwing", () => {
    const bad = { bankId: "bank-x", version: 1, review_status: "passed", sections: [{ id: { toString: null } }] };
    expect(() =>
      loadSimBank({
        files: {
          banks: { "../../content/simulations/bank-x.json": bad },
          hebrew: { "../../content/simulations/he/bank-x.json": { bankId: "bank-x", explanations: {} } },
        },
      }),
    ).not.toThrow();
  });

  it("keeps a section with one excluded question and removes that question", () => {
    const made = makeBank("bank-x", 1, "passed");
    const bank = made.bank as SimBankFile & {
      excluded_by_review?: { id: string; finding: string }[];
    };
    const first = bank.sections[0]!;
    const excluded = first.questions[1]!.id;
    bank.excluded_by_review = [{ id: excluded, finding: "f-1" }];
    const loaded = loadSimBank({ files: files(made), includePending: false });
    const served = loaded?.sections.find((section) => section.id === first.id);
    expect(served?.questions).toHaveLength(first.questions.length - 1);
    expect(served?.questions.some((question) => question.id === excluded)).toBe(
      false,
    );
    expect(loaded?.sections).toHaveLength(bank.sections.length);
    expect(hasFreshInventory(loaded!.sections, new Set())).toBe(true);
  });

  it("holds back a section with two excluded questions", () => {
    const made = makeBank("bank-x", 1, "passed");
    const bank = made.bank as SimBankFile & {
      excluded_by_review?: { id: string; finding: string }[];
    };
    const first = bank.sections[0]!;
    bank.excluded_by_review = first.questions.slice(0, 2).map((question, i) => ({
      id: question.id,
      finding: `f-${i}`,
    }));
    const loaded = loadSimBank({ files: files(made), includePending: false });
    expect(loaded?.sections.some((section) => section.id === first.id)).toBe(
      false,
    );
    expect(loaded?.sections).toHaveLength(bank.sections.length - 1);
  });

  it("holds back sections named directly by an exclusion", () => {
    const made = makeBank("bank-x", 1, "passed");
    const bank = made.bank as SimBankFile & {
      excluded_by_review?: { id: string; finding: string }[];
    };
    const first = bank.sections[0]!.id;
    bank.excluded_by_review = [{ id: first, finding: "f-1" }];
    const loaded = loadSimBank({ files: files(made), includePending: false });
    expect(loaded?.sections.some((s) => s.id === first)).toBe(false);
    expect(loaded?.sections.length).toBe(bank.sections.length - 1);
  });

  it("gates pending banks", () => {
    const f = files(makeBank("bank-p", 1, "pending_cross_provider"));
    expect(loadSimBank({ files: f, includePending: false })).toBeNull();
    expect(loadSimBank({ files: f, includePending: true })?.bankId).toBe(
      "bank-p",
    );
  });

  it("never loads rejected banks", () => {
    expect(
      loadSimBank({
        files: files(makeBank("bank-r", 1, "rejected")),
        includePending: true,
      }),
    ).toBeNull();
  });

  it("returns a passed bank with explanations", () => {
    const bank = loadSimBank({
      files: files(makeBank("bank-a", 1)),
      includePending: false,
    });
    expect(bank?.bankId).toBe("bank-a");
    expect(Object.keys(bank!.explanations).length).toBeGreaterThan(0);
  });

  it("picks the higher version, then the later bankId", () => {
    expect(
      loadSimBank({
        files: files(makeBank("bank-a", 1), makeBank("bank-b", 2)),
      })?.bankId,
    ).toBe("bank-b");
    expect(
      loadSimBank({
        files: files(makeBank("bank-b", 1), makeBank("bank-a", 3)),
      })?.bankId,
    ).toBe("bank-a");
    expect(
      loadSimBank({
        files: files(makeBank("bank-a", 2), makeBank("bank-b", 2)),
      })?.bankId,
    ).toBe("bank-b");
  });

  it("skips invalid banks and mismatched partner names without throwing", () => {
    const bad = makeBank("bank-bad", 9);
    bad.bank.sections[0]!.id = "oops";
    expect(
      loadSimBank({ files: files(bad, makeBank("bank-a", 1)) })?.bankId,
    ).toBe("bank-a");
    const f = files(makeBank("bank-a", 1));
    f.hebrew = {
      "../../content/simulations/he/other.json": makeBank("bank-a", 1).he,
    };
    expect(loadSimBank({ files: f })).toBeNull();
    expect(
      loadSimBank({
        files: { banks: { x: 5, y: { review_status: "passed" } }, hebrew: {} },
      }),
    ).toBeNull();
  });
});
