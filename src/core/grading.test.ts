import { describe, expect, it } from "vitest";
import type { ChoiceExercise, Exercise, MatchExercise, TypedExercise } from "../content/exercise";
import { exerciseProblems, grade, normalizeAnswer } from "./grading";

const base = {
  id: "e1",
  version: 1,
  familyId: "f1",
  senseIds: ["s1", "s2"],
  skill: "vocabulary" as const,
  template: "cafe" as const,
  licence: { source: "test", licence: "CC0", attribution: "none" },
};
const choice: ChoiceExercise = {
  ...base,
  kind: "choice",
  evidenceType: "comprehension",
  passage: "Despite the rain, we left.",
  prompt: "Meaning of despite?",
  options: ["because of", "in spite of"],
  correctIndex: 1,
  evidence: { start: 0, end: 7 },
};
const match: MatchExercise = {
  ...base,
  kind: "match",
  evidenceType: "comprehension",
  pairs: [
    { english: "cat", senseId: "s1" },
    { english: "dog", senseId: "s2" },
  ],
};
const typed: TypedExercise = {
  ...base,
  kind: "typed",
  evidenceType: "recall",
  prompt: "Type it",
  acceptedAnswers: ["Don't stop."],
};

describe("normalizeAnswer", () => {
  it("normalizes case, spaces and trailing punctuation", () => {
    expect(normalizeAnswer("  Despite  the RAIN. ")).toBe("despite the rain");
  });
  it("matches curly apostrophes", () => {
    expect(normalizeAnswer("don’t")).toBe(normalizeAnswer("don't"));
  });
});

describe("grade", () => {
  it("grades choice", () => {
    expect(grade(choice, { kind: "choice", index: 1 })).toBe("correct");
    expect(grade(choice, { kind: "choice", index: 0 })).toBe("incorrect");
  });
  it("grades match", () => {
    expect(grade(match, { kind: "match", pairs: { cat: "s1", dog: "s2" } })).toBe("correct");
    expect(grade(match, { kind: "match", pairs: { cat: "s2", dog: "s2" } })).toBe("incorrect");
  });
  it("grades typed", () => {
    expect(grade(typed, { kind: "typed", text: "don’t  STOP!" })).toBe("correct");
    expect(grade(typed, { kind: "typed", text: "stop" })).toBe("incorrect");
  });
  it("throws on kind mismatch", () => {
    expect(() => grade(choice, { kind: "typed", text: "x" })).toThrow();
  });
});

describe("exerciseProblems", () => {
  it("accepts valid exercises", () => {
    for (const ex of [choice, match, typed] as Exercise[]) {
      expect(exerciseProblems(ex)).toEqual([]);
    }
  });
  it("flags choice problems", () => {
    expect(exerciseProblems({ ...choice, evidenceType: "recall" })).toHaveLength(1);
    expect(exerciseProblems({ ...choice, correctIndex: 5 })).toHaveLength(1);
    expect(exerciseProblems({ ...choice, evidence: { start: 0, end: 999 } })).toHaveLength(1);
  });
  it("flags fractional or NaN evidence offsets", () => {
    expect(exerciseProblems({ ...choice, evidence: { start: 0.5, end: 2 } })).toHaveLength(1);
    expect(exerciseProblems({ ...choice, evidence: { start: 0, end: 2.5 } })).toHaveLength(1);
    expect(exerciseProblems({ ...choice, evidence: { start: Number.NaN, end: 2 } })).toHaveLength(1);
    expect(exerciseProblems({ ...choice, evidence: { start: 0, end: Number.NaN } })).toHaveLength(1);
  });
  it("flags pair sense not in senseIds", () => {
    expect(exerciseProblems({ ...match, senseIds: ["s1"] })).toHaveLength(1);
  });
});
