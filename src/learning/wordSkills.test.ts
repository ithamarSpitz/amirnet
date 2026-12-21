import { describe, expect, it } from "vitest";
import type { SkillAnswer, SkillStatus, WordSkillRow } from "./wordSkills";
import { focusNext, generatedItemKind, skillStatus, skillTotals } from "./wordSkills";

const NOW = new Date("2027-01-10T20:00:00Z");
let serial = 0;

function answer(over: Partial<SkillAnswer> = {}): SkillAnswer {
  return {
    opportunityId: `answer-${serial++}`,
    phase: "initial",
    outcome: "correct",
    confidence: "knew",
    aided: false,
    submittedAt: new Date(NOW.getTime() - 1000),
    itemKind: "typed",
    itemValid: true,
    ...over,
  };
}

describe("skillStatus", () => {
  it("requires valid independent initial or delayed evidence with no later failure", () => {
    expect(skillStatus([answer()], NOW)).toBe("knows");
    expect(skillStatus([answer({ phase: "delayed" })], NOW)).toBe("knows");
    expect(skillStatus([answer({ phase: "practice" })], NOW)).toBe("needs_practice");
    expect(skillStatus([answer({ outcome: "incorrect" })], NOW)).toBe("needs_practice");
    expect(skillStatus([answer({ confidence: "guessed" })], NOW)).toBe("needs_practice");
  });

  it("ignores aided, invalid, unresolved, undecided and future answers", () => {
    expect(
      skillStatus(
        [
          answer({ aided: true }),
          answer({ itemValid: false }),
          answer({ itemKind: null }),
          answer({ outcome: "pending" }),
          answer({ submittedAt: new Date(NOW.getTime() + 1) }),
        ],
        NOW,
      ),
    ).toBe("not_checked");
  });

  it("lets a later independent success recover from a failure, but not a practice success", () => {
    const early = new Date(NOW.getTime() - 3000);
    const middle = new Date(NOW.getTime() - 2000);
    const late = new Date(NOW.getTime() - 1000);
    expect(
      skillStatus(
        [answer({ submittedAt: early }), answer({ submittedAt: middle, outcome: "incorrect" }), answer({ submittedAt: late })],
        NOW,
      ),
    ).toBe("knows");
    expect(
      skillStatus(
        [
          answer({ submittedAt: early }),
          answer({ submittedAt: middle, outcome: "incorrect" }),
          answer({ submittedAt: late, phase: "practice" }),
        ],
        NOW,
      ),
    ).toBe("needs_practice");
  });
});

describe("focus and totals", () => {
  const cases: [SkillStatus, SkillStatus, ReturnType<typeof focusNext>][] = [
    ["knows", "knows", "periodic_reviews"],
    ["knows", "needs_practice", "writing"],
    ["needs_practice", "knows", "meaning"],
    ["needs_practice", "needs_practice", "meaning_and_writing"],
    ["knows", "not_checked", "independent_spelling_check"],
    ["not_checked", "knows", "meaning_check"],
    ["not_checked", "needs_practice", "meaning_check_and_writing"],
    ["not_checked", "not_checked", "meaning_check_and_independent_spelling_check"],
    ["needs_practice", "not_checked", "meaning_and_independent_spelling_check"],
  ];

  it.each(cases)("maps %s / %s to %s", (meaning, spelling, focus) => {
    expect(focusNext(meaning, spelling)).toBe(focus);
  });

  it("counts each word row once per measure", () => {
    const rows: WordSkillRow[] = [
      { senseId: "beautiful", meaning: "knows", spelling: "knows", focus: "periodic_reviews" },
      { senseId: "necessary", meaning: "knows", spelling: "needs_practice", focus: "writing" },
      { senseId: "environment", meaning: "needs_practice", spelling: "knows", focus: "meaning" },
      { senseId: "journey", meaning: "needs_practice", spelling: "needs_practice", focus: "meaning_and_writing" },
      { senseId: "adventure", meaning: "knows", spelling: "not_checked", focus: "independent_spelling_check" },
    ];
    expect(skillTotals(rows)).toEqual({
      meaning: { knows: 3, needs_practice: 2, not_checked: 0 },
      spelling: { knows: 2, needs_practice: 2, not_checked: 1 },
    });
  });
});

describe("generated item kinds", () => {
  it("recognises established prefixes and rejects combined or game records", () => {
    expect(generatedItemKind("gen:recall:a")).toBe("typed");
    expect(generatedItemKind("gen:cloze:a")).toBe("typed");
    expect(generatedItemKind("gen:gloss:a")).toBe("choice");
    expect(generatedItemKind("gen:match:p1")).toBe("match");
    expect(generatedItemKind("gen:game:tiles:a")).toBeNull();
    expect(generatedItemKind("combined-score:a")).toBeNull();
  });
});
