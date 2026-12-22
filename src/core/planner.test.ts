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

describe("buildDailyPlan spelling tasks", () => {
  const day = "2027-01-10";
  const practice = (over: Partial<PlanTask> = {}) =>
    t("spelling_practice", 4, { id: "spell:ie_ei:a+b", ...over });
  const transfer = (over: Partial<PlanTask> = {}) =>
    t("spelling_transfer", 2, { id: "transfer:vowel:c+d", ...over });
  const learns = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      t("unassigned_new_sense", 6, { id: `learn:s${i + 1}`, order: i }),
    );
  const run = (tasks: PlanTask[], requestedMinutes = 60, dueSpelling?: string) =>
    buildDailyPlan({ ...base, localDay: day, requestedMinutes, tasks, dueSpelling });
  const ids = (plan: { tasks: PlanTask[] }) => plan.tasks.map((x) => x.id);

  it("places transfer then practice after the recalls and before the assessment", () => {
    const plan = run([...learns(2), practice(), transfer()]);
    expect(ids(plan)).toEqual([
      "learn:s1", "learn:s2", "recall:s1", "recall:s2",
      "transfer:vowel:c+d", "spell:ie_ei:a+b", "assess",
    ]);
    const without = run(learns(2));
    expect(ids(without)).toEqual(["learn:s1", "learn:s2", "recall:s1", "recall:s2", "assess"]);
  });

  it("does not create an assessment for spelling tasks alone", () => {
    const plan = run([practice(), transfer()]);
    expect(ids(plan)).toEqual(["transfer:vowel:c+d", "spell:ie_ei:a+b"]);
    expect(plan.remainingMinutes).toBe(54);
  });

  it("skips a non-due practice and a transfer when work is carried over", () => {
    const carried = t("prior_learner_action", 5, { id: "check:x" });
    const plan = run([carried, practice(), transfer()]);
    expect(ids(plan)).toEqual(["check:x", "assess"]);
  });

  it("skips them when an obligation did not fit, or the budget is full", () => {
    const due = [1, 2].map((i) => t("due_review", 8, { id: `r${i}`, dueAt: new Date(2027, 0, i) }));
    expect(ids(run([...due, practice(), transfer()], 10))).toEqual(["r1"]);
    expect(ids(run([...learns(2), practice(), transfer()], 12)).filter((x) => /^(spell|transfer):/.test(x))).toEqual([]);
    expect(ids(run([...learns(1), practice(), transfer()], 9)).filter((x) => /^(spell|transfer):/.test(x))).toEqual([]);
  });

  it("adds a due practice anyway, trimming the newest new material first", () => {
    const tasks = [...learns(3), practice()];
    const plan = run(tasks, 24, "spell:ie_ei:a+b");
    // 3 learns + 3 recalls = 24 minutes with no room: the last learn and its recall go.
    expect(ids(plan)).toEqual(["learn:s1", "learn:s2", "recall:s1", "recall:s2", "spell:ie_ei:a+b", "assess"]);
    expect(plan.deferred).toEqual([{ id: "learn:s3", reason: "over_budget" }]);
  });

  it("trims new senses before new skills, and never removes other tasks", () => {
    const skill = t("unassigned_new_skill", 10, { id: "skill:x", order: 0 });
    const sense = t("unassigned_new_sense", 6, { id: "learn:s1", order: 1 });
    const plan = run([skill, sense, practice()], 16, "spell:ie_ei:a+b");
    expect(ids(plan)).toContain("skill:x");
    expect(ids(plan)).not.toContain("learn:s1");
    const review = t("due_review", 12, { id: "r1", dueAt: new Date(2027, 0, 1) });
    const full = run([review, practice()], 12, "spell:ie_ei:a+b");
    expect(ids(full)).toEqual(["r1", "spell:ie_ei:a+b"]);
    const carried = t("prior_learner_action", 30, { id: "p1" });
    const withPrior = run([carried, practice()], 20, "spell:ie_ei:a+b");
    expect(ids(withPrior)).toEqual(["p1", "spell:ie_ei:a+b"]);
  });

  it("gives a transfer no exception, even next to a due practice", () => {
    const plan = run([...learns(2), practice(), transfer()], 20, "spell:ie_ei:a+b");
    expect(ids(plan).some((x) => x.startsWith("transfer:"))).toBe(false);
    expect(ids(plan)).toContain("spell:ie_ei:a+b");
  });
});

describe("buildDailyPlan games", () => {
  const day = "2027-02-10";
  const game = (mech: string, ids: string[]): PlanTask => ({
    id: `game:${mech}:${ids.join("+")}`,
    kind: "game",
    minutes: 3,
    dueAt: null,
    order: 0,
  });
  // Stub chooser: vocabulary memory/tiles, grammar order/sort, all over fixed words.
  const chooser =
    (opts: { vocab?: string[] | null; grammar?: string[] | null; useLearn?: boolean } = {}) =>
    (skill: "vocabulary" | "grammar", learn: string[], seq: number): PlanTask | null => {
      const fixed = skill === "vocabulary" ? (opts.vocab === undefined ? ["p1", "p2", "p3", "p4"] : opts.vocab) : opts.grammar === undefined ? ["p1", "p2"] : opts.grammar;
      if (fixed === null) return null;
      const ids = opts.useLearn ? [...fixed, ...learn] : fixed;
      const odd = seq % 2 === 1;
      const mech = skill === "vocabulary" ? (odd ? "memory" : "tiles") : odd ? "order" : "sort";
      return game(mech, ids);
    };
  const learn = (id: string, order = 0) => t("unassigned_new_sense", 6, { id: `learn:${id}`, order });
  const run = (over: Partial<Parameters<typeof buildDailyPlan>[0]>) =>
    buildDailyPlan({ ...base, localDay: day, requestedMinutes: 60, tasks: [], seq: 1, gameFor: chooser(), ...over });
  const gamesOf = (p: ReturnType<typeof buildDailyPlan>) => p.tasks.filter((x) => x.kind === "game").map((x) => x.id);

  it("gives a game-only day two games, grammar first on odd days, and no assessment", () => {
    const odd = run({ seq: 1 });
    expect(gamesOf(odd)).toEqual(["game:order:p1+p2", "game:memory:p1+p2+p3+p4"]);
    expect(odd.tasks.some((x) => x.kind === "day_assessment")).toBe(false);
    expect(odd.reason).toBe("new_material");
    expect(gamesOf(run({ seq: 2 }))).toEqual(["game:tiles:p1+p2+p3+p4", "game:sort:p1+p2"]);
  });

  it("falls back to the other skill and to no game", () => {
    expect(gamesOf(run({ gameFor: chooser({ grammar: null }) }))).toEqual(["game:memory:p1+p2+p3+p4"]);
    expect(gamesOf(run({ gameFor: chooser({ grammar: null, vocab: null }) }))).toEqual([]);
  });

  it("keeps the guaranteed game with a full budget by trimming new material only", () => {
    const tasks = [learn("a", 1), learn("b", 2), learn("c", 3)];
    const due = t("due_review", 20, { id: "due" });
    const p = run({ tasks: [...tasks, due], requestedMinutes: 38, gameFor: chooser({ useLearn: true }) });
    // 20 + 6 + 6 = 32 fits; the game (3) and its recalls push past 38: newest learn goes first.
    expect(gamesOf(p).length).toBeGreaterThanOrEqual(1);
    expect(p.tasks.some((x) => x.id === "due")).toBe(true);
    expect(p.deferred.every((d) => d.reason === "over_budget")).toBe(true);
    expect(p.deferred.map((d) => d.id)).not.toContain("due");
    const counted = p.tasks.filter((x) => x.kind !== "day_assessment").reduce((s, x) => s + x.minutes, 0);
    expect(counted).toBeLessThanOrEqual(38);
  });

  it("adds the guaranteed game even when nothing can be trimmed", () => {
    const due = t("due_review", 30, { id: "due" });
    const p = run({ tasks: [due], requestedMinutes: 31 });
    expect(gamesOf(p)).toEqual(["game:order:p1+p2"]);
  });

  it("never uses a sense whose learn task was trimmed", () => {
    const due = t("due_review", 20, { id: "due" });
    const p = run({
      tasks: [due, learn("a", 1), learn("b", 2)],
      requestedMinutes: 36,
      gameFor: chooser({ useLearn: true }),
    });
    const survivors = p.tasks.filter((x) => x.id.startsWith("learn:")).map((x) => x.id.slice(6));
    for (const g of gamesOf(p)) {
      for (const id of g.split(":")[2]!.split("+")) {
        if (id === "a" || id === "b") expect(survivors).toContain(id);
      }
    }
    expect(survivors.length).toBeLessThan(2);
  });

  it("adds the second game only within the remaining budget and when nothing is carried over", () => {
    const tight = run({ tasks: [t("due_review", 56, { id: "due" })] });
    expect(gamesOf(tight)).toHaveLength(1);
    const prior = run({ tasks: [t("prior_learner_action", 5, { id: "pr" })] });
    expect(gamesOf(prior)).toHaveLength(1);
    expect(gamesOf(run({}))).toHaveLength(2);
  });

  it("places a game that uses today's words after all recalls, others after the learn and check tasks", () => {
    const tasks = [learn("a", 1), learn("b", 2), t("matured_assigned_check", 3, { id: "check:z", order: 0 })];
    const own = run({ tasks, gameFor: chooser({ useLearn: true }) });
    const lastRecall = Math.max(...own.tasks.map((x, i) => (x.kind === "same_day_recall" ? i : -1)));
    for (const g of gamesOf(own)) expect(own.tasks.findIndex((x) => x.id === g)).toBeGreaterThan(lastRecall);
    expect(own.tasks.at(-1)?.kind).toBe("day_assessment");

    const other = run({ tasks, gameFor: chooser() });
    const lastStudy = Math.max(...other.tasks.map((x, i) => (/^(learn|check):/.test(x.id) ? i : -1)));
    expect(other.tasks.findIndex((x) => x.kind === "game")).toBe(lastStudy + 1);
  });

  it("counts a game as a task and puts games before spelling and the assessment", () => {
    const p = run({
      tasks: [learn("a", 1), t("spelling_practice", 4, { id: "spell:ie_ei:x+y" })],
      dueSpelling: "spell:ie_ei:x+y",
    });
    const ids = p.tasks.map((x) => x.id);
    expect(ids.indexOf("spell:ie_ei:x+y")).toBeGreaterThan(Math.max(...ids.map((x, i) => (x.startsWith("game:") ? i : -1))));
    expect(ids.at(-1)).toBe("assess");
  });

  it("plans no games without a chooser", () => {
    expect(buildDailyPlan({ ...base, localDay: day, tasks: [] }).tasks).toEqual([]);
  });
});

describe("buildDailyPlan skill practice", () => {
  const day = "2027-01-10";
  const focus = (over: Partial<PlanTask> = {}) => t("skill_practice", 4, { id: "focus:a+b+c+d", ...over });
  const learns = (count: number) =>
    Array.from({ length: count }, (_, i) => t("unassigned_new_sense", 6, { id: `learn:s${i + 1}`, order: i }));
  const run = (tasks: PlanTask[], skillPractice: PlanTask | null | undefined, requestedMinutes = 60) =>
    buildDailyPlan({ ...base, localDay: day, requestedMinutes, tasks, skillPractice });
  const ids = (plan: { tasks: PlanTask[] }) => plan.tasks.map((x) => x.id);

  it("places it after the spelling tasks and before the assessment", () => {
    const practice = t("spelling_practice", 4, { id: "spell:ie_ei:x+y" });
    const plan = run([...learns(1), practice], focus());
    expect(ids(plan)).toEqual(["learn:s1", "recall:s1", "spell:ie_ei:x+y", "focus:a+b+c+d", "assess"]);
  });

  it("plans none without a task", () => {
    expect(ids(run(learns(1), null))).toEqual(["learn:s1", "recall:s1", "assess"]);
    expect(ids(run(learns(1), undefined))).toEqual(["learn:s1", "recall:s1", "assess"]);
  });

  it("does not create an assessment for the focus task alone", () => {
    expect(ids(run([], focus()))).toEqual(["focus:a+b+c+d"]);
  });

  it("is skipped when work is carried over", () => {
    const carried = t("prior_learner_action", 5, { id: "check:x" });
    const plan = run([carried], focus());
    expect(ids(plan)).toEqual(["check:x", "assess"]);
    expect(plan.deferred).toEqual([{ id: "focus:a+b+c+d", reason: "backlog" }]);
  });

  it("is skipped when an obligation did not fit", () => {
    const due = [1, 2].map((i) => t("due_review", 8, { id: `r${i}`, dueAt: new Date(2027, 0, i) }));
    expect(ids(run(due, focus(), 10))).toEqual(["r1"]);
  });

  it("is skipped when the budget is full, and fits when it is exactly met", () => {
    const full = run(learns(1), focus(), 11);
    expect(ids(full)).not.toContain("focus:a+b+c+d");
    expect(full.deferred).toContainEqual({ id: "focus:a+b+c+d", reason: "over_budget" });
    expect(ids(run(learns(1), focus(), 12))).toContain("focus:a+b+c+d");
  });

  it("counts its minutes in the budget", () => {
    expect(run([], focus()).remainingMinutes).toBe(56);
  });
});

describe("buildDailyPlan grammar", () => {
  const day = "2027-02-10";
  const lesson = (id = "glesson:ch-g01-a"): PlanTask => ({ id, kind: "grammar_lesson", minutes: 6, dueAt: null, order: 0 });
  const gcheck = (id: string, at: number): PlanTask => ({
    id,
    kind: "grammar_check",
    minutes: 2,
    dueAt: new Date(2027, 1, at),
    order: at,
  });
  const learn = (id: string): PlanTask => ({ id: `learn:${id}`, kind: "unassigned_new_sense", minutes: 6, dueAt: null, order: 0 });
  const vocabCheck: PlanTask = { id: "check:c1", kind: "matured_assigned_check", minutes: 3, dueAt: new Date(2027, 1, 1), order: 0 };
  const plan = (tasks: PlanTask[], grammar?: { lesson: PlanTask | null; checks: PlanTask[] }, requestedMinutes = 60, extra = {}) =>
    buildDailyPlan({ localDay: day, isSimulationDay: false, requestedMinutes, tasks, grammar, ...extra });

  it("plans nothing without grammar data", () => {
    const p = plan([learn("a")]);
    expect(p.tasks.some((x) => x.kind === "grammar_lesson" || x.kind === "grammar_check")).toBe(false);
  });

  it("puts grammar after the learn and check tasks and before games, spelling and the assessment", () => {
    const spell: PlanTask = { id: "spell:x", kind: "spelling_practice", minutes: 3, dueAt: null, order: 0 };
    const p = plan(
      [vocabCheck, learn("a"), spell],
      { lesson: lesson(), checks: [gcheck("gcheck:ch-g01-b", 3)] },
      60,
      {
        seq: 2,
        gameFor: () => ({ id: "game:order:x+y", kind: "game", minutes: 3, dueAt: null, order: 0 }),
      },
    );
    const ids = p.tasks.map((x) => x.id);
    expect(ids.indexOf("check:c1")).toBeLessThan(ids.indexOf("gcheck:ch-g01-b"));
    expect(ids.indexOf("learn:a")).toBeLessThan(ids.indexOf("gcheck:ch-g01-b"));
    expect(ids.indexOf("gcheck:ch-g01-b")).toBeLessThan(ids.indexOf("glesson:ch-g01-a"));
    expect(ids.indexOf("glesson:ch-g01-a")).toBeLessThan(ids.indexOf("game:order:x+y"));
    expect(ids.indexOf("game:order:x+y")).toBeLessThan(ids.indexOf("spell:x"));
    expect(ids[ids.length - 1]).toBe("assess");
  });

  it("keeps the guaranteed lesson by trimming new vocabulary only", () => {
    const p = plan([vocabCheck, learn("a"), learn("b")], { lesson: lesson(), checks: [] }, 12);
    const ids = p.tasks.map((x) => x.id);
    expect(ids).toContain("check:c1");
    expect(ids).toContain("glesson:ch-g01-a");
    expect(ids.filter((id) => id.startsWith("learn:"))).toEqual([]);
    expect(p.deferred.filter((d) => d.reason === "over_budget").length).toBeGreaterThanOrEqual(1);
  });

  it("guarantees the earliest-due check, and the lesson only when no check is due", () => {
    const withCheck = plan([learn("a")], { lesson: lesson(), checks: [gcheck("gcheck:early", 2), gcheck("gcheck:late", 5)] }, 8);
    const ids = withCheck.tasks.map((x) => x.id);
    expect(ids).toContain("gcheck:early");
    expect(ids).not.toContain("glesson:ch-g01-a");
    const only = plan([], { lesson: lesson(), checks: [] }, 3);
    expect(only.tasks.map((x) => x.id)).toEqual(["glesson:ch-g01-a"]);
  });

  it("fits the other grammar tasks into the remaining budget, checks before the lesson", () => {
    const g = { lesson: lesson(), checks: [gcheck("gcheck:a", 2), gcheck("gcheck:b", 3)] };
    const tight = plan([], g, 5);
    expect(tight.tasks.map((x) => x.id)).toEqual(["gcheck:a", "gcheck:b"]);
    expect(tight.deferred).toContainEqual({ id: "glesson:ch-g01-a", reason: "over_budget" });
    const roomy = plan([], g, 10);
    expect(roomy.tasks.map((x) => x.id)).toEqual(["gcheck:a", "gcheck:b", "glesson:ch-g01-a"]);
  });

  it("plans at most two checks", () => {
    const g = { lesson: null, checks: [gcheck("gcheck:a", 2), gcheck("gcheck:b", 3), gcheck("gcheck:c", 4)] };
    expect(plan([], g).tasks.map((x) => x.id)).toEqual(["gcheck:a", "gcheck:b"]);
  });

  it("plans the guaranteed grammar task on a backlog day and defers the others", () => {
    const prior: PlanTask = { id: "p1", kind: "prior_learner_action", minutes: 5, dueAt: null, order: 0 };
    const g = { lesson: lesson(), checks: [gcheck("gcheck:a", 2), gcheck("gcheck:b", 3)] };
    const p = plan([prior], g);
    expect(p.tasks.map((x) => x.id)).toEqual(["p1", "gcheck:a"]);
    expect(p.deferred).toContainEqual({ id: "gcheck:b", reason: "backlog" });
    expect(p.deferred).toContainEqual({ id: "glesson:ch-g01-a", reason: "backlog" });
  });

  it("keeps the guaranteed task when nothing can be trimmed, and never trims checks", () => {
    const p = plan([vocabCheck], { lesson: lesson(), checks: [] }, 8);
    expect(p.tasks.map((x) => x.id).slice(0, 2)).toEqual(["check:c1", "glesson:ch-g01-a"]);
    expect(p.remainingMinutes).toBe(0);
  });

  it("does not create an assessment for grammar alone", () => {
    expect(plan([], { lesson: lesson(), checks: [] }).tasks.some((x) => x.kind === "day_assessment")).toBe(false);
  });
});
