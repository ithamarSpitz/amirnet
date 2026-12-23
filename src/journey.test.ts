// One scripted learner samples the route by default and keeps the original complete route
// behind JOURNEY_FULL=1. Both use the real packs, learning logic and gate with a fake clock.
// Every invariant is its own test; a failure message names the day, country and task.
import { beforeAll, describe, expect, it } from "vitest";
import { ROUTE } from "./content/route.ts";
import { runJourney, runSampledJourney, startOfCountry, type InvariantId, type JourneyReport } from "./journey/learner.ts";

const full = process.env.JOURNEY_FULL === "1";
const JOURNEY_TIMEOUT_MS = full ? 3_600_000 : 60_000;

let report: JourneyReport;

beforeAll(async () => {
  report = full ? await runJourney({ seed: 20, japanDays: 3 }) : await runSampledJourney({ seed: 20 });
  const lines = ROUTE.map((c) => `${c}: ${report.perCountry[c].days} learning days, ${(report.perCountry[c].ms / 1000).toFixed(1)} s`);
  console.info(`journey: ${report.learner.log.length} learning days in ${(report.totalMs / 1000).toFixed(1)} s\n${lines.join("\n")}`);
}, JOURNEY_TIMEOUT_MS);

function problems(id: InvariantId): string[] {
  return report.learner.violations.filter((v) => v.invariant === id).map((v) => v.message);
}

describe(`scripted learner, Switzerland to Japan (${full ? "full" : "sampled"})`, () => {
  it("every plan has a task and no task points at missing content", () => {
    expect(problems("plan-content")).toEqual([]);
  });

  it("every practice set has exactly PRACTICE_SET_SIZE different questions", () => {
    expect(problems("practice-set")).toEqual([]);
  });

  it("a supported spelling pattern gets practice within 3 learning days", () => {
    expect(problems("spelling-practice")).toEqual([]);
  });

  it("each country gets a lesson for a new grammar rule within its first 3 days", () => {
    expect(problems("grammar-lesson")).toEqual([]);
  });

  it("grammar checks use only shown rules of open countries", () => {
    expect(problems("grammar-check")).toEqual([]);
  });

  it("the day assessment follows the study tasks and has at most ASSESSMENT_CAP items", () => {
    expect(problems("assessment")).toEqual([]);
  });

  it("the route moves forward only through the gate, and the new country is planned next", () => {
    expect(problems("route")).toEqual([]);
    const { transitions } = report.learner;
    expect(transitions).toHaveLength(ROUTE.length - 1);
    expect(transitions.map((t) => t.from)).toEqual(ROUTE.slice(0, transitions.length));
  });

  it("reaches Japan and finishes at least 3 days there", () => {
    expect(problems("reach-japan")).toEqual([]);
    expect(report.learner.daysIn.japan).toBeGreaterThanOrEqual(3);
    for (const c of ROUTE) expect(report.learner.daysIn[c], c).toBeGreaterThanOrEqual(3);
    if (!full) expect(report.learner.daysIn).toEqual({ switzerland: 7, england: 3, italy: 3, japan: 3 });
  });
});

describe("startOfCountry", () => {
  it("returns the learner of Switzerland on the first learning day, after setup and placement", async () => {
    const start = await startOfCountry("switzerland");
    expect(await start.store.getSettings()).not.toBeNull();
    expect(await start.store.getCurrentPlan()).toBeNull();
    expect(await start.store.listUnlocks()).toEqual([]);
  });
});
