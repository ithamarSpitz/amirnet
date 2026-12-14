import { describe, expect, it } from "vitest";
import {
  CORE_PLAN,
  canMoveOn,
  hasFreshInventory,
  nextLevel,
  pickSection,
  primaryStatus,
  readinessDeviceOk,
  readinessValid,
  remainingMs,
  scaledSectionMinutes,
} from "./engine";

const c = (level: 1 | 2 | 3, correct: number, allocated: number) => ({ level, correct, allocated });

describe("nextLevel", () => {
  it("starts at 2", () => expect(nextLevel([])).toBe(2));
  it("3/6 stays, 2/6 down, 5/6 up", () => {
    expect(nextLevel([c(2, 3, 6)])).toBe(2);
    expect(nextLevel([c(2, 2, 6)])).toBe(1);
    expect(nextLevel([c(2, 5, 6)])).toBe(3);
  });
  it("clamps", () => {
    expect(nextLevel([c(1, 0, 4)])).toBe(1);
    expect(nextLevel([c(3, 4, 4)])).toBe(3);
  });
  it("is cumulative", () => {
    // last section 4/4 but overall 4/12 -> down from 3
    expect(nextLevel([c(2, 0, 8), c(3, 4, 4)])).toBe(2);
  });
  it("zero allocated stays", () => expect(nextLevel([c(3, 0, 0)])).toBe(3));
});

const mk = (id: string, type: string, level: number) => ({ id, type, level });

describe("pickSection", () => {
  const secs = [mk("b", "reading", 2), mk("a", "reading", 2), mk("c", "reading", 1)];
  it("skips exposed, by id order", () => {
    expect(pickSection(secs, "reading", 2, new Set())?.id).toBe("a");
    expect(pickSection(secs, "reading", 2, new Set(["a"]))?.id).toBe("b");
  });
  it("null when used up", () => {
    expect(pickSection(secs, "reading", 2, new Set(["a", "b"]))).toBeNull();
  });
});

describe("hasFreshInventory", () => {
  const full = [1, 2, 3].flatMap((l) => [
    ...[1, 2, 3].map((i) => mk(`sc${l}${i}`, "sentence_completion", l)),
    mk(`rd${l}`, "reading", l),
    ...[1, 2].map((i) => mk(`rs${l}${i}`, "restatement", l)),
  ]);
  it("true when complete", () => expect(hasFreshInventory(full, new Set())).toBe(true));
  it("false when a level lacks reading", () => {
    expect(hasFreshInventory(full.filter((s) => s.id !== "rd3"), new Set())).toBe(false);
  });
  it("false when exposed", () => expect(hasFreshInventory(full, new Set(["rd1"]))).toBe(false));
});

describe("misc", () => {
  it("core plan", () => {
    expect(CORE_PLAN.map((p) => p.type)).toEqual([
      "sentence_completion",
      "sentence_completion",
      "reading",
      "restatement",
      "restatement",
      "sentence_completion",
    ]);
  });
  it("canMoveOn", () => {
    expect(canMoveOn(["a", "b"], { a: 0, b: 1 })).toBe(true);
    expect(canMoveOn(["a", "b"], { a: 0, b: null })).toBe(false);
    expect(canMoveOn(["a", "b"], { a: 0 })).toBe(false);
  });
  it("remainingMs", () => {
    expect(remainingMs(new Date(5000), new Date(2000))).toBe(3000);
    expect(remainingMs(new Date(1000), new Date(2000))).toBe(0);
  });
  it("scales minutes to the questions served", () => {
    expect(scaledSectionMinutes({ questions: 4, minutes: 4 }, 3)).toBe(3);
    expect(scaledSectionMinutes({ questions: 5, minutes: 15 }, 4)).toBe(12);
    expect(scaledSectionMinutes({ questions: 3, minutes: 6 }, 2)).toBe(4);
  });
  it("device", () => {
    expect(readinessDeviceOk({ confirmedDesktop: true, finePointer: true })).toBe(true);
    expect(readinessDeviceOk({ confirmedDesktop: true, finePointer: false })).toBe(false);
  });
  it("primaryStatus precedence", () => {
    expect(primaryStatus({ invalid: true, unanswered: true, correct: true })).toBe("invalid");
    expect(primaryStatus({ unanswered: true, assisted: true })).toBe("unanswered");
    expect(primaryStatus({ assisted: true, undecided: true })).toBe("assisted");
    expect(primaryStatus({ undecided: true, correct: true })).toBe("undecided");
    expect(primaryStatus({ correct: true })).toBe("independent_correct");
    expect(primaryStatus({})).toBe("independent_wrong");
  });
  it("readinessValid", () => {
    const ok = { mode: "readiness", status: "finished", disqualified: [], closedPositions: 6 };
    expect(readinessValid(ok)).toBe(true);
    expect(readinessValid({ ...ok, mode: "practice" })).toBe(false);
    expect(readinessValid({ ...ok, disqualified: ["pause"] })).toBe(false);
    expect(readinessValid({ ...ok, closedPositions: 5 })).toBe(false);
    expect(readinessValid({ ...ok, status: "abandoned" })).toBe(false);
  });
});
