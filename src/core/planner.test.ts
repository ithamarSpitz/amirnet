import { describe, expect, it } from "vitest";
import { buildDailyPlan, type PlanTask, type TaskKind } from "./planner";

let n = 0;
function t(kind: TaskKind, minutes: number, extra: Partial<PlanTask> = {}): PlanTask {
  n += 1;
  return { id: `t${String(n).padStart(2, "0")}`, kind, minutes, dueAt: null, order: n, ...extra };
}
const base = { isSimulationDay: false, requestedMinutes: 60 };

describe("buildDailyPlan", () => {
  it("puts prior work first and blocks new senses", () => {
    const p1 = t("prior_learner_action", 5, { id: "p1", order: 2 });
    const p2 = t("prior_learner_action", 5, { id: "p2", order: 1 });
    const r = [1, 2, 3].map((i) =>
      t("due_review", 5, { id: `r${i}`, dueAt: new Date(2027, 0, i), order: 0 }),
    );
    const s = t("unassigned_new_sense", 5, { id: "s1" });
    const plan = buildDailyPlan({
      ...base,
      localDay: "2027-01-10",
      tasks: [s, ...r, p1, p2],
    });
    expect(plan.tasks.map((x) => x.id)).toEqual(["p2", "p1", "r1", "r2", "r3"]);
    expect(plan.deferred).toEqual([{ id: "s1", reason: "backlog" }]);
    expect(plan.reason).toBe("prior_work");
  });

  it("handles the simulation day rules", () => {
    const sim = t("simulation_obligation", 120, { id: "sim" });
    const day = "2027-01-15";
    const a = buildDailyPlan({ localDay: day, isSimulationDay: true, requestedMinutes: 60, tasks: [sim] });
    expect(a.tasks.map((x) => x.id)).toEqual(["sim"]);
    expect(a.remainingMinutes).toBe(60);
    expect(a.reason).toBe("obligations");
    const prior = t("prior_learner_action", 10, { id: "pr" });
    const b = buildDailyPlan({ localDay: day, isSimulationDay: true, requestedMinutes: 60, tasks: [sim, prior] });
    expect(b.deferred).toEqual([{ id: "sim", reason: "prior_work_first" }]);
    const c = buildDailyPlan({ localDay: day, isSimulationDay: false, requestedMinutes: 60, tasks: [sim] });
    expect(c.deferred).toEqual([{ id: "sim", reason: "not_simulation_day" }]);
    expect(c.reason).toBe("empty");
  });

  it("plans new skills before senses after the service period, deferring on backlog", () => {
    const sense = t("unassigned_new_sense", 30, { id: "sense", order: 1 });
    const skill = t("unassigned_new_skill", 30, { id: "skill", order: 9 });
    const plan = buildDailyPlan({
      localDay: "2027-02-10",
      isSimulationDay: false,
      requestedMinutes: 400,
      tasks: [sense, skill],
    });
    expect(plan.budgetMinutes).toBe(360);
    expect(plan.tasks.map((x) => x.id)).toEqual(["skill", "sense"]);
    expect(plan.remainingMinutes).toBe(300);
    expect(plan.reason).toBe("new_material");

    const big = t("due_review", 400, { id: "big" });
    const backlog = buildDailyPlan({
      localDay: "2027-02-10",
      isSimulationDay: false,
      requestedMinutes: 400,
      tasks: [sense, skill, big],
    });
    expect(backlog.deferred).toEqual([
      { id: "big", reason: "over_budget" },
      { id: "skill", reason: "backlog" },
      { id: "sense", reason: "backlog" },
    ]);
    expect(backlog.tasks).toEqual([]);
    expect(backlog.reason).toBe("obligations");
  });

  it("counts a post-service simulation against the budget, before reviews", () => {
    const sim = t("simulation_obligation", 120, { id: "sim" });
    const rev = t("due_review", 10, { id: "rev" });
    const plan = buildDailyPlan({
      localDay: "2027-02-10",
      isSimulationDay: true,
      requestedMinutes: 360,
      tasks: [rev, sim],
    });
    expect(plan.tasks.map((x) => x.id)).toEqual(["sim", "rev"]);
    expect(plan.remainingMinutes).toBe(230);
  });

  it("keeps server-only tasks in waiting without affecting reason", () => {
    const srv = t("server_only_pending", 5, { id: "srv" });
    const opt = t("optional_existing_practice", 5, { id: "opt" });
    const plan = buildDailyPlan({ ...base, localDay: "2027-01-10", tasks: [srv, opt] });
    expect(plan.tasks).toEqual([]);
    expect(plan.waiting.map((x) => x.id)).toEqual(["srv"]);
    expect(plan.reason).toBe("empty");
  });

  it("is deterministic and does not mutate input", () => {
    const tasks = [
      t("due_review", 5, { id: "a", dueAt: new Date(2027, 0, 2) }),
      t("due_review", 5, { id: "b", dueAt: null }),
      t("prior_learner_action", 5, { id: "c" }),
      t("unassigned_new_skill", 5, { id: "d" }),
    ];
    const copy = [...tasks];
    const input = { ...base, localDay: "2027-01-10", tasks };
    const first = buildDailyPlan(input);
    expect(tasks).toEqual(copy);
    const second = buildDailyPlan({ ...input, tasks: [...tasks].reverse() });
    expect(second).toEqual(first);
  });
});

describe("same-day recall", () => {
  const learn = (id: string, order: number) => t("unassigned_new_sense", 6, { id: `learn:${id}`, order });
  const plan = (tasks: PlanTask[], shows?: (id: string) => string[]) =>
    buildDailyPlan({ ...base, requestedMinutes: 360, localDay: "2027-06-10", tasks, shows }).tasks.map((x) => x.id);

  it("adds one recall per learn task after at least two unrelated tasks", () => {
    const ids = plan([learn("a", 1), learn("b", 2), learn("c", 3), learn("d", 4)]);
    for (const s of ["a", "b", "c", "d"]) {
      expect(ids.filter((i) => i === `recall:${s}`)).toHaveLength(1);
      const gap = ids.indexOf(`recall:${s}`) - ids.indexOf(`learn:${s}`) - 1;
      expect(gap).toBeGreaterThanOrEqual(2);
    }
  });

  it("puts a recall after all other tasks when the plan is short", () => {
    expect(plan([learn("a", 1)])).toEqual(["learn:a", "recall:a", "assess"]);
    expect(plan([learn("a", 1), learn("b", 2)])).toEqual(["learn:a", "learn:b", "recall:a", "recall:b", "assess"]);
  });

  it("moves a recall past a task that shows its word, plus one more unrelated task", () => {
    const tasks = [learn("a", 1), learn("b", 2), learn("c", 3), learn("d", 4), learn("e", 5)];
    const plain = plan(tasks);
    expect(plain.indexOf("recall:a")).toBe(3);
    const ids = plan(tasks, (id) => (id === "learn:c" ? ["a"] : []));
    expect(ids.indexOf("recall:a")).toBeGreaterThan(ids.indexOf("learn:c") + 1);
    // Past learn:c (which shows the word) and one more unrelated task, learn:d.
    expect(ids.indexOf("recall:a")).toBeGreaterThanOrEqual(ids.indexOf("learn:d") + 1);
    expect(ids.indexOf("recall:a")).toBeGreaterThan(plain.indexOf("recall:a"));
  });
});

describe("day assessment", () => {
  const p = (tasks: PlanTask[]) =>
    buildDailyPlan({ ...base, localDay: "2027-01-10", tasks }).tasks;

  it("ends every plan with study work with one assessment, always last", () => {
    const tasks = p([
      t("prior_learner_action", 5, { id: "check:x", order: 0 }),
      t("unassigned_new_sense", 6, { id: "learn:a", order: 1 }),
    ]);
    const ids = tasks.map((x) => x.id);
    expect(ids.filter((i) => i === "assess")).toHaveLength(1);
    expect(ids.at(-1)).toBe("assess");
    expect(tasks.at(-1)?.kind).toBe("day_assessment");
  });

  it("decides by id prefix, so a carried learn task counts", () => {
    expect(p([t("prior_learner_action", 5, { id: "learn:a" })]).map((x) => x.id)).toContain("assess");
    expect(p([t("prior_learner_action", 5, { id: "recall:a" })]).map((x) => x.id)).toContain("assess");
  });

  it("adds none to a plan without learn, recall or check tasks", () => {
    expect(p([t("due_review", 5, { id: "rev:a" })]).map((x) => x.id)).toEqual(["rev:a"]);
    expect(p([])).toEqual([]);
  });
});
