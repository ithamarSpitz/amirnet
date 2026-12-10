import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, coreTotals, validateExamProfile, type ExamProfile } from "./examProfile";

const clone = (): ExamProfile => structuredClone(DEFAULT_PROFILE);

describe("exam profile", () => {
  it("default profile is valid with 23 questions and 39 minutes", () => {
    expect(validateExamProfile(DEFAULT_PROFILE)).toEqual([]);
    expect(coreTotals(DEFAULT_PROFILE)).toEqual({ questions: 23, minutes: 39 });
  });

  it("rejects a wrong question total", () => {
    const p = clone();
    p.core[2]!.questions = 4;
    expect(validateExamProfile(p).some((e) => e.includes("question total"))).toBe(true);
  });

  it("rejects a missing position", () => {
    const p = clone();
    p.core = p.core.filter((s) => s.position !== 6);
    expect(validateExamProfile(p).some((e) => e.includes("positions"))).toBe(true);
  });

  it("rejects a duplicated position", () => {
    const p = clone();
    p.core[2]!.position = 2;
    expect(validateExamProfile(p).some((e) => e.includes("positions"))).toBe(true);
  });

  it("rejects writing of 80-120 words", () => {
    const p = clone();
    p.tail.writing.minWords = 80;
    expect(validateExamProfile(p).some((e) => e.includes("words"))).toBe(true);
  });

  it("rejects wrong experimental questions or minutes", () => {
    const p = clone();
    p.tail.experimental.types[0]!.questions = 999;
    p.tail.experimental.types[2]!.minutes = 10;
    const errors = validateExamProfile(p);
    expect(errors.some((e) => e.includes("lecture_conversation") && e.includes("questions"))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes("word_formation") && e.includes("minutes"))).toBe(true);
  });

  it("rejects extra or duplicate experimental options", () => {
    const extra = clone();
    extra.tail.experimental.types.push({ type: "reading", questions: 5, minutes: 15 });
    expect(validateExamProfile(extra).some((e) => e.includes("reading"))).toBe(true);

    const dup = clone();
    dup.tail.experimental.types.push({ type: "word_formation", questions: 4, minutes: 3 });
    expect(validateExamProfile(dup).some((e) => e.includes("exactly once"))).toBe(true);
  });

  it("rejects a non-positive version", () => {
    const p = clone();
    p.version = 0;
    expect(validateExamProfile(p)).toContain("version must be a positive integer");
  });
});
