// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;
let n = 0;

const TASKS = [
  { id: "t1", kind: "due_review", minutes: 5 },
  { id: "t2", kind: "unassigned_new_skill", minutes: 10 },
  { id: "t3", kind: "simulation_obligation", minutes: 0 },
];

type PlanJson = {
  id: string;
  local_day: string;
  tasks: {
    task_id: string;
    position: number;
    kind: string;
    minutes: number;
    status: string;
    completed_at: string | null;
  }[];
};

const TODAY = "(now() at time zone 'Asia/Jerusalem')::date";

beforeAll(async () => {
  t = await createTestDb();
});

beforeEach(async () => {
  n += 1;
  a = await t.createUser(`ra${n}@example.com`);
  b = await t.createUser(`rb${n}@example.com`);
});

afterAll(async () => {
  await t.close();
});

describe("get_plan", () => {
  it("returns the saved plan with tasks in position order", async () => {
    const id = (
      await t.asUser<{ id: string }>(
        a,
        "select public.save_daily_plan($1::jsonb) as id",
        [JSON.stringify(TASKS)],
      )
    )[0]!.id;
    await t.asUser(a, "select public.complete_plan_task($1, 't2')", [id]);
    const plan = (
      await t.asUser<{ plan: PlanJson }>(
        a,
        `select public.get_plan(${TODAY}) as plan`,
      )
    )[0]!.plan;
    expect(plan.id).toBe(id);
    expect(typeof plan.local_day).toBe("string");
    expect(plan.tasks.map((x) => [x.task_id, x.position])).toEqual([
      ["t1", 1],
      ["t2", 2],
      ["t3", 3],
    ]);
    expect(plan.tasks[0]!).toMatchObject({
      kind: "due_review",
      minutes: 5,
      status: "pending",
      completed_at: null,
    });
    expect(plan.tasks[1]!.status).toBe("done");
    expect(plan.tasks[1]!.completed_at).not.toBeNull();
  });

  it("returns SQL null for a day without a plan", async () => {
    const rows = await t.asUser<{ plan: unknown }>(
      a,
      "select public.get_plan('2000-01-01') as plan",
    );
    expect(rows).toEqual([{ plan: null }]);
  });

  it("shows nothing of another learner's plan", async () => {
    await t.asUser(a, "select public.save_daily_plan($1::jsonb)", [
      JSON.stringify(TASKS),
    ]);
    const rows = await t.asUser<{ plan: unknown }>(
      b,
      `select public.get_plan(${TODAY}) as plan`,
    );
    expect(rows).toEqual([{ plan: null }]);
  });
});

describe("server_now", () => {
  it("returns a timestamp to a learner", async () => {
    const now = (
      await t.asUser<{ now: Date }>(a, "select public.server_now() as now")
    )[0]!.now;
    expect(Math.abs(new Date(now).getTime() - Date.now())).toBeLessThan(60_000);
  });
});

describe("permissions", () => {
  it("denies anon both functions", async () => {
    await expect(t.asAnon("select public.server_now()")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.asAnon("select public.get_plan('2000-01-01')"),
    ).rejects.toThrow(/permission denied/);
  });
});
