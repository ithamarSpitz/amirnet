import { describe, expect, it } from "vitest";
import type { Exercise } from "../content/exercise";
import type { GrammarRule } from "../content/grammar";
import type { SamplePack } from "../content/samplePack";
import { combinePacks } from "../App";
import type { EvidenceEvent } from "../core/mastery";
import type { PlanAttempt, SeenFamily } from "../data/learningStore";
import {
  grammarExercisesForTask,
  isRuleUnit,
  parseGrammarTask,
  planGrammar,
  withoutRuleAttempts,
  withoutRuleEvidence,
  type GrammarDay,
  type GrammarSource,
} from "./grammarTasks";

const HOUR = 3_600_000;
const NOW = new Date("2027-02-10T12:00:00Z");
const licence = { source: "test", licence: "CC0", attribution: "none" };

function rule(id: string): GrammarRule {
  return {
    id,
    unitId: id.slice(0, 6),
    stage: 1,
    title: `title ${id}`,
    body: `body ${id}`,
    examples: ["One example sentence goes here today.", "Another example sentence goes here too."],
    exerciseIds: [],
  };
}

/** Six families: choice comprehension f1-f3 and f6, typed recall f4-f5. */
function exercisesOf(ruleId: string): Exercise[] {
  const base = (n: number) => ({
    id: `${ruleId}-e${n}`,
    version: 1,
    familyId: `${ruleId}-f${n}`,
    senseIds: [`rule:${ruleId}`],
    skill: "grammar" as const,
    template: "suitcase" as const,
    licence,
  });
  const choice = (n: number): Exercise => ({
    ...base(n),
    evidenceType: "comprehension",
    kind: "choice",
    passage: null,
    prompt: "p",
    options: ["a", "b"],
    correctIndex: 0,
    evidence: null,
  });
  const typedRecall = (n: number): Exercise => ({
    ...base(n),
    evidenceType: "recall",
    kind: "typed",
    prompt: "p",
    acceptedAnswers: ["x"],
  });
  return [choice(1), choice(2), choice(3), typedRecall(4), typedRecall(5), choice(6)];
}

const A = "ch-g01-a";
const B = "ch-g01-b";
const C = "ch-g01-c";
const source: GrammarSource = {
  current: [rule(A), rule(B), rule(C)],
  rules: [rule(A), rule(B), rule(C)],
  exercises: [A, B, C].flatMap(exercisesOf),
};

const seenOf = (ruleId: string, ...ns: number[]): SeenFamily[] =>
  ns.map((n) => ({ senseId: `rule:${ruleId}`, familyId: `${ruleId}-f${n}` }));

function event(ruleId: string, at: Date, over: Partial<EvidenceEvent> = {}): EvidenceEvent {
  return {
    id: `${ruleId}-${at.getTime()}-${over.itemFamilyId ?? ""}`,
    senseId: `rule:${ruleId}`,
    phase: "initial",
    evidenceType: "comprehension",
    outcome: "correct",
    confidence: "knew",
    aided: false,
    itemFamilyId: `${ruleId}-f1`,
    itemValid: true,
    submittedAt: at,
    ...over,
  };
}

/** The two initial answers that start a rule's cycle at `at`. */
function taught(ruleId: string, at: Date): EvidenceEvent[] {
  return [
    event(ruleId, at),
    event(ruleId, new Date(at.getTime() + 1000), { evidenceType: "recall", itemFamilyId: `${ruleId}-f4` }),
  ];
}

function attempt(ruleId: string, at: number, outcome: "correct" | "incorrect", slot = `p1:glesson:${ruleId}|x`): PlanAttempt {
  return {
    opportunityId: `o${at}`,
    taskSlotId: slot,
    itemId: `i${at}`,
    familyId: `${ruleId}-f1`,
    senseIds: [`rule:${ruleId}`],
    evidenceType: "comprehension",
    phase: "initial",
    outcome,
    confidence: "knew",
    aided: false,
    submittedAt: new Date(at),
  };
}

const day = (seq: number, taskIds: string[] = [], attempts: PlanAttempt[] = []): GrammarDay => ({
  planId: `p${seq}`,
  seq,
  taskIds,
  attempts,
});

const plan = (over: Partial<Parameters<typeof planGrammar>[0]> = {}) =>
  planGrammar({ source, events: [], seen: [], days: [], seq: 1, now: NOW, ...over });

describe("combinePacks", () => {
  const packOf = (id: string, rules: GrammarRule[], ex: Exercise[]): SamplePack => ({
    packId: id,
    countryId: id,
    senses: [],
    rules: [],
    stations: [],
    exercises: [],
    explanations: {},
    grammarRules: rules,
    grammarExercises: ex,
  });

  it("keeps the grammar fields of every open country", () => {
    const one = packOf("switzerland", [rule(A)], exercisesOf(A));
    const two = packOf("england", [rule("en-g01-x")], exercisesOf("en-g01-x"));
    const combined = combinePacks([one, two], "switzerland");
    expect(combined.grammarRules?.map((r) => r.id)).toEqual([A, "en-g01-x"]);
    expect(combined.grammarExercises).toHaveLength(12);
    expect(combinePacks([one], "switzerland")).toBe(one);
  });
});

describe("rule evidence helpers", () => {
  it("recognise and drop rule units", () => {
    expect(isRuleUnit("rule:x")).toBe(true);
    expect(isRuleUnit("remote")).toBe(false);
    expect(withoutRuleEvidence([{ senseId: "rule:x" }, { senseId: "s1" }])).toEqual([{ senseId: "s1" }]);
    expect(withoutRuleAttempts([{ senseIds: ["rule:x"] }, { senseIds: ["s1"] }])).toEqual([{ senseIds: ["s1"] }]);
  });

  it("parse the task ids", () => {
    expect(parseGrammarTask("glesson:r")).toEqual({ kind: "lesson", ruleId: "r" });
    expect(parseGrammarTask("grelesson:r")).toEqual({ kind: "relesson", ruleId: "r" });
    expect(parseGrammarTask("gcheck:r")).toEqual({ kind: "check", ruleId: "r" });
    expect(parseGrammarTask("check:r")).toBeNull();
  });
});

describe("grammarExercisesForTask", () => {
  it("builds a lesson of three families: comprehension and recall initial, one more choice practice", () => {
    const items = grammarExercisesForTask(`glesson:${A}`, source.exercises, []);
    expect(items.map((x) => x.phase)).toEqual(["initial", "initial", "practice"]);
    expect(items.map((x) => [x.exercise.kind, x.exercise.evidenceType])).toEqual([
      ["choice", "comprehension"],
      ["typed", "recall"],
      ["choice", "comprehension"],
    ]);
    expect(new Set(items.map((x) => x.exercise.familyId)).size).toBe(3);
    expect(items.every((x) => x.exercise.senseIds[0] === `rule:${A}`)).toBe(true);
  });

  it("gives a re-lesson the seen families, never an unseen one while a seen one of the type is left", () => {
    const items = grammarExercisesForTask(`grelesson:${A}`, source.exercises, seenOf(A, 3, 5, 2));
    expect(items.map((x) => x.exercise.familyId)).toEqual([`${A}-f2`, `${A}-f5`, `${A}-f3`]);
    // No seen typed recall: the recall comes from an unseen family.
    const some = grammarExercisesForTask(`grelesson:${A}`, source.exercises, seenOf(A, 3));
    expect(some[0]?.exercise.familyId).toBe(`${A}-f3`);
    expect(some[1]?.exercise.familyId).toBe(`${A}-f4`);
  });

  it("returns [] when a lesson cannot be built", () => {
    const noRecall = source.exercises.filter((e) => e.evidenceType !== "recall");
    expect(grammarExercisesForTask(`glesson:${A}`, noRecall, [])).toEqual([]);
  });

  it("gives a check one unseen family, recall first, in the delayed phase", () => {
    const items = grammarExercisesForTask(`gcheck:${A}`, source.exercises, seenOf(A, 1, 2, 4));
    expect(items).toHaveLength(1);
    expect(items[0]?.phase).toBe("delayed");
    expect(items[0]?.exercise.familyId).toBe(`${A}-f5`);
    expect(grammarExercisesForTask(`gcheck:${A}`, source.exercises, seenOf(A, 1, 2, 3, 4, 5, 6))).toEqual([]);
  });
});

describe("planGrammar", () => {
  it("plans nothing without rules", () => {
    expect(plan({ source: { current: [], rules: [], exercises: [] } })).toEqual({ lesson: null, checks: [] });
  });

  it("plans one lesson per day in rule order", () => {
    expect(plan().lesson?.id).toBe(`glesson:${A}`);
    const next = plan({ events: taught(A, new Date(NOW.getTime() - HOUR)) });
    expect(next.lesson?.id).toBe(`glesson:${B}`);
  });

  it("takes new lessons only from the current country", () => {
    const p = plan({ source: { ...source, current: [rule(C)] } });
    expect(p.lesson?.id).toBe(`glesson:${C}`);
  });

  it("skips a rule whose lesson cannot be built", () => {
    const exercises = source.exercises.filter((e) => !(e.senseIds[0] === `rule:${A}` && e.evidenceType === "recall"));
    expect(plan({ source: { ...source, exercises } }).lesson?.id).toBe(`glesson:${B}`);
  });

  it("re-teaches after the last two graded answers were wrong, not on the next two days, again from the third", () => {
    const events = taught(A, new Date(NOW.getTime() - 3 * HOUR));
    const wrong = [attempt(A, 1000, "incorrect"), attempt(A, 2000, "incorrect")];
    const days = [day(1, [`glesson:${A}`], wrong)];
    expect(plan({ events, days, seq: 2 }).lesson?.id).toBe(`grelesson:${A}`);
    const relesson = [...days, day(2, [`grelesson:${A}`])];
    expect(plan({ events, days: relesson, seq: 3 }).lesson?.id).toBe(`glesson:${B}`);
    expect(plan({ events, days: relesson, seq: 4 }).lesson?.id).toBe(`glesson:${B}`);
    expect(plan({ events, days: relesson, seq: 5 }).lesson?.id).toBe(`grelesson:${A}`);
  });

  it("ignores game slots and needs two wrong answers in a row", () => {
    const events = taught(A, new Date(NOW.getTime() - 3 * HOUR));
    const game = attempt(A, 3000, "incorrect", "p1:game:order:rx.x|y");
    const oneWrong = [attempt(A, 1000, "incorrect"), attempt(A, 2000, "correct"), game];
    expect(plan({ events, days: [day(1, [], oneWrong)], seq: 2 }).lesson?.id).toBe(`glesson:${B}`);
    const wrongThenGame = [attempt(A, 1000, "correct"), attempt(A, 2000, "incorrect"), game];
    expect(plan({ events, days: [day(1, [], wrongThenGame)], seq: 2 }).lesson?.id).toBe(`glesson:${B}`);
  });

  it("re-teaches a rule whose cycle is learning with no open cycle", () => {
    const events = [event(A, new Date(NOW.getTime() - 3 * HOUR), { outcome: "incorrect" })];
    expect(plan({ events, seq: 2 }).lesson?.id).toBe(`grelesson:${A}`);
  });

  it("plans checks only when due and with an unseen family, at most two, earliest due first", () => {
    const old = (ruleId: string, hoursAgo: number) => taught(ruleId, new Date(NOW.getTime() - hoursAgo * HOUR));
    const events = [...old(A, 30), ...old(B, 50), ...old(C, 40)];
    const checks = plan({ events, seen: [...seenOf(A, 1, 4), ...seenOf(B, 1, 4)] }).checks;
    expect(checks.map((c) => c.id)).toEqual([`gcheck:${B}`, `gcheck:${C}`]);
    expect(checks.every((c) => c.kind === "grammar_check" && c.minutes === 2)).toBe(true);
    // Not due yet.
    expect(plan({ events: old(A, 5) }).checks).toEqual([]);
    // Due but every family seen.
    expect(plan({ events: old(A, 30), seen: seenOf(A, 1, 2, 3, 4, 5, 6) }).checks).toEqual([]);
  });

  it("covers taught rules of every open country for checks, new lessons from the current one", () => {
    const other = rule("en-g01-x");
    const src: GrammarSource = {
      current: [rule(A)],
      rules: [other, rule(A)],
      exercises: [...exercisesOf("en-g01-x"), ...exercisesOf(A)],
    };
    const p = planGrammar({
      source: src,
      events: taught("en-g01-x", new Date(NOW.getTime() - 30 * HOUR)),
      seen: [],
      days: [],
      seq: 2,
      now: NOW,
    });
    expect(p.checks.map((c) => c.id)).toEqual(["gcheck:en-g01-x"]);
    expect(p.lesson?.id).toBe(`glesson:${A}`);
  });
});
