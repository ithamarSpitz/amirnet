import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack";
import type { PlanAttempt } from "../data/learningStore";
import { buildDailyReport } from "./dailyReport";
import { buildPracticeRound, highestRound, practiceAssessmentId, practiceSlotTask } from "./practiceAgain";

const pack = loadSamplePack();
const P = "plan-1";
const NOW = new Date("2027-01-10T10:00:00Z");

function att(task: string, itemId: string, senseIds: string[], outcome: "correct" | "incorrect" = "correct"): PlanAttempt {
  return {
    opportunityId: `opp-${task}-${itemId}`,
    taskSlotId: `${P}:${task}|${itemId}`,
    itemId,
    familyId: `fam-${itemId}`,
    senseIds,
    evidenceType: "recall",
    phase: "practice",
    outcome,
    confidence: "knew",
    aided: false,
    submittedAt: NOW,
  };
}

const taskIds = ["learn:remote", "learn:despite", "recall:remote", "recall:despite", "assess"];
// The day's tasks used ex-*-choice and ex-*-t1; the assessment used generated items.
const attempts: PlanAttempt[] = [
  att("learn:remote", "ex-remote-choice", ["remote"]),
  att("learn:remote", "ex-remote-t1", ["remote"]),
  att("learn:despite", "ex-despite-choice", ["despite"]),
  att("learn:despite", "ex-despite-t1", ["despite"]),
  att("recall:remote", "gen:recall:remote", ["remote"]),
  att("recall:despite", "gen:recall:despite", ["despite"], "incorrect"),
  att("assess", "gen:cloze:remote", ["remote"]),
  att("assess", "gen:cloze:despite", ["despite"], "incorrect"),
  att("assess", "gen:gloss:remote", ["remote"]),
  att("assess", "gen:gloss:despite", ["despite"]),
];
// Families the learner has seen (every batch family answered that day).
const seen = attempts.filter((a) => !a.itemId.startsWith("gen:")).map((a) => ({ senseId: a.senseIds[0]!, familyId: `fam-${a.itemId}` }));
const realSeen = [
  { senseId: "remote", familyId: "fam-ex-remote-choice" },
  { senseId: "remote", familyId: "fam-ex-remote-t1" },
  { senseId: "despite", familyId: "fam-ex-despite-choice" },
  { senseId: "despite", familyId: "fam-ex-despite-t1" },
];

function round(extra: { seen?: typeof realSeen; usedItemIds?: string[] } = {}) {
  const report = buildDailyReport({ planId: P, taskIds, attempts, events: [], now: NOW });
  return buildPracticeRound({
    report,
    senses: pack.senses,
    exercises: pack.exercises,
    seen: extra.seen ?? realSeen,
    usedItemIds: extra.usedItemIds ?? attempts.map((a) => a.itemId),
    shown: [],
  });
}

describe("buildPracticeRound", () => {
  it("uses no exercise of the day when an alternative exists, weak words first", () => {
    void seen;
    // The t2 families are seen too (answered on an earlier day), so they are fresh questions.
    const items = round({
      seen: [
        ...realSeen,
        { senseId: "remote", familyId: "fam-ex-remote-t2" },
        { senseId: "despite", familyId: "fam-ex-despite-t2" },
      ],
    });
    const used = new Set(attempts.map((a) => a.itemId));
    expect(items.map((i) => i.senseIds[0])).toEqual(["despite", "remote"]);
    expect(items.map((i) => i.id)).toEqual(["ex-despite-t2", "ex-remote-t2"]);
    for (const i of items) expect(used.has(i.id)).toBe(false);
  });

  it("takes batch exercises only from families already seen", () => {
    // Seen only the choice and t1 families: the unseen t2 family is never spent.
    const items = round();
    expect(items.some((i) => i.id.includes("-t2"))).toBe(false);
    // With the t2 family seen, it is a valid new question.
    const withT2 = round({ seen: [...realSeen, { senseId: "remote", familyId: "fam-ex-remote-t2" }] });
    expect(withT2.some((i) => i.id === "ex-remote-t2")).toBe(true);
  });

  it("falls back to reuse rather than nothing when every alternative is spent", () => {
    const all = pack.exercises.map((e) => e.id);
    const items = round({ usedItemIds: [...all, "gen:cloze:remote", "gen:cloze:despite", "gen:gloss:remote", "gen:gloss:despite"] });
    expect(items.length).toBe(2);
  });
});

describe("round numbering", () => {
  it("finds the highest round and names slots and sessions", () => {
    expect(highestRound(P, attempts)).toBe(0);
    expect(highestRound(P, [...attempts, att("practice1", "x", ["remote"]), att("practice3", "y", ["remote"])])).toBe(3);
    expect(practiceSlotTask(P, 2)).toBe("plan-1:practice2");
    expect(practiceAssessmentId(P, 2)).toBe("practice:plan-1:2");
  });
});
