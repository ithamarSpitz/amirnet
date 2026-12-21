import { describe, expect, it } from "vitest";
import type { Exercise } from "./exercise";
import {
  applyGrammarReviewExclusions,
  grammarUnitProblems,
  type GrammarUnitFile,
  type HebrewGrammarFile,
} from "./grammar";

const ruleId = "ch-g01-word-order";

function exercise(index: number): Exercise {
  const common = {
    id: `${ruleId}-${index}`,
    version: 1,
    familyId: `${ruleId}-f${index}`,
    senseIds: [`rule:${ruleId}`],
    skill: "grammar" as const,
    licence: { source: "Original", licence: "CC0", attribution: "AmirNet" },
  };
  if (index <= 3) {
    return {
      ...common,
      kind: "choice",
      evidenceType: "comprehension",
      template: index % 2 === 0 ? "archive" : "cafe",
      passage: null,
      prompt: `Choice ${index}`,
      options: ["One", "Two"],
      correctIndex: 0,
      evidence: null,
    };
  }
  return {
    ...common,
    kind: "typed",
    evidenceType: "recall",
    template: "word_factory",
    prompt: `Typed ${index}`,
    acceptedAnswers: ["answer"],
  };
}

function fixture(): { unit: GrammarUnitFile; hebrew: HebrewGrammarFile } {
  const exercises = Array.from({ length: 6 }, (_, index) => exercise(index + 1));
  return {
    unit: {
      unitId: "ch-g01",
      countryId: "switzerland",
      version: 1,
      review_status: "passed",
      stage: 1,
      rules: [
        {
          id: ruleId,
          examples: ["The guide opened the map.", "The map was open on the table."],
        },
      ],
      exercises,
    },
    hebrew: {
      title: "Unit",
      rules: { [ruleId]: { title: "Rule", body: "Body" } },
      explanations: Object.fromEntries(
        exercises
          .filter((item) => item.kind === "choice")
          .map((item) => [item.id, ["First", "Second"]]),
      ),
    },
  };
}

function problems(change: (unit: GrammarUnitFile, hebrew: HebrewGrammarFile) => void): string[] {
  const { unit, hebrew } = fixture();
  change(unit, hebrew);
  return grammarUnitProblems(unit, hebrew, "switzerland");
}

describe("grammar unit validation", () => {
  it("accepts a complete authored unit", () => {
    const { unit, hebrew } = fixture();
    expect(grammarUnitProblems(unit, hebrew, "switzerland")).toEqual([]);
  });

  it("validates unit metadata and identifiers", () => {
    const result = problems((unit) => {
      unit.unitId = "bad";
      unit.countryId = "england";
      unit.version = 0;
      unit.stage = 0;
      unit.review_status = "passed" as "rejected";
      (unit as { review_status: string }).review_status = "unknown";
    });
    expect(result.some((problem) => problem.includes("invalid unit id"))).toBe(true);
    expect(result.some((problem) => problem.includes("review_status"))).toBe(true);
    expect(result.some((problem) => problem.includes("countryId"))).toBe(true);
    expect(result.filter((problem) => problem.includes("positive integer"))).toHaveLength(2);
  });

  it("requires a lowercase-letter rule slug belonging to the unit", () => {
    const digit = problems((unit) => {
      unit.rules[0]!.id = "ch-g01-rule2";
    });
    expect(digit.some((problem) => problem.includes("invalid id for unit"))).toBe(true);

    const otherUnit = problems((unit) => {
      unit.rules[0]!.id = "ch-g02-word-order";
    });
    expect(otherUnit.some((problem) => problem.includes("invalid id for unit"))).toBe(true);
  });

  it("requires the Hebrew partner and all learner-facing text", () => {
    const { unit } = fixture();
    expect(grammarUnitProblems(unit, undefined, "switzerland").some((p) => p.includes("partner"))).toBe(
      true,
    );
    const result = problems((_unit, hebrew) => {
      hebrew.title = "";
      hebrew.rules[ruleId] = { title: "", body: "" };
    });
    expect(result.some((problem) => problem.includes("Hebrew title"))).toBe(true);
    expect(result.some((problem) => problem.includes("Hebrew title or body"))).toBe(true);
  });

  it("requires two examples and the authored family inventory", () => {
    const result = problems((unit) => {
      unit.rules[0]!.examples = ["", "Only one useful example"];
      unit.exercises.pop();
      unit.exercises.pop();
      unit.exercises[1]!.familyId = unit.exercises[0]!.familyId;
    });
    expect(result.some((problem) => problem.includes("two non-empty examples"))).toBe(true);
    expect(result.some((problem) => problem.includes("fewer than six"))).toBe(true);
    expect(result.some((problem) => problem.includes("one exercise per family"))).toBe(true);
    expect(result.some((problem) => problem.includes("two typed recalls"))).toBe(true);
  });

  it("requires three choice comprehensions", () => {
    const result = problems((unit) => {
      unit.exercises = unit.exercises.filter((item) => item.id !== `${ruleId}-3`);
    });
    expect(result.some((problem) => problem.includes("three choice comprehensions"))).toBe(true);
  });

  it("validates exercise target, ids, template, grading, and explanations", () => {
    const result = problems((unit, hebrew) => {
      const item = unit.exercises[0]!;
      item.skill = "vocabulary";
      item.senseIds = ["rule:outside", "rule:extra"];
      item.id = "bad-exercise";
      item.familyId = "bad-family";
      item.template = "suitcase";
      item.evidenceType = "recall";
      if (item.kind === "choice") item.correctIndex = 9;
      delete hebrew.explanations[`${ruleId}-1`];
    });
    expect(result.some((problem) => problem.includes("exactly one rule"))).toBe(true);
    expect(result.some((problem) => problem.includes("invalid id"))).toBe(true);
    expect(result.some((problem) => problem.includes("invalid family"))).toBe(true);
    expect(result.some((problem) => problem.includes("invalid template"))).toBe(true);
    expect(result.some((problem) => problem.includes("invalid evidence type"))).toBe(true);
    expect(result.some((problem) => problem.includes("correctIndex"))).toBe(true);
    expect(result.some((problem) => problem.includes("explanation per option"))).toBe(true);
  });

  it("validates review exclusions", () => {
    const result = problems((unit) => {
      unit.excluded_by_review = [
        { id: "missing", finding: "finding" },
        { id: `${ruleId}-1`, finding: "" },
      ];
    });
    expect(result.some((problem) => problem.includes("unknown exercise"))).toBe(true);
    expect(result.some((problem) => problem.includes("without a finding"))).toBe(true);
  });
});

describe("grammar review filtering", () => {
  it("keeps a rule with five families, two choices, and typed recall", () => {
    const { unit } = fixture();
    unit.excluded_by_review = [{ id: `${ruleId}-3`, finding: "review" }];
    const shown = applyGrammarReviewExclusions(unit);
    expect(shown.rules.map(({ id }) => id)).toEqual([ruleId]);
    expect(shown.exercises).toHaveLength(5);
  });

  it("hides a rule and all its exercises when it falls below the minimum", () => {
    const { unit } = fixture();
    unit.excluded_by_review = [
      { id: `${ruleId}-1`, finding: "review" },
      { id: `${ruleId}-2`, finding: "review" },
    ];
    const shown = applyGrammarReviewExclusions(unit);
    expect(shown.rules).toEqual([]);
    expect(shown.exercises).toEqual([]);
  });
});
