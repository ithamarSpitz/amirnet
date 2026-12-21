// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;

const THREE = [
  { id: "t1", kind: "due_review", minutes: 5 },
  { id: "t2", kind: "unassigned_new_skill", minutes: 10 },
  { id: "t3", kind: "simulation_obligation", minutes: 0 },
];

const save = (u: string, tasks: unknown) =>
  t.asUser<{ id: string }>(
    u,
    "select public.save_daily_plan($1::jsonb) as id",
    [JSON.stringify(tasks)],
  );

let n = 0;

// One database for the file keeps the suite fast; each test gets fresh users.
beforeAll(async () => {
  t = await createTestDb();
});

beforeEach(async () => {
  n += 1;
  a = await t.createUser(`a${n}@example.com`);
  b = await t.createUser(`b${n}@example.com`);
});

afterAll(async () => {
  await t.close();
});

describe("save_daily_plan", () => {
  it("stores tasks in order, pending, on the Jerusalem day", async () => {
    const [{ id }] = (await save(a, THREE)) as [{ id: string }];
    const tasks = await t.asUser<Record<string, unknown>>(
      a,
      "select task_id, position, kind, minutes, status, completed_at from public.plan_tasks where plan_id = $1 order by position",
      [id],
    );
    expect(
      tasks.map((r) => [r.task_id, r.position, r.status, r.completed_at]),
    ).toEqual([
      ["t1", 1, "pending", null],
      ["t2", 2, "pending", null],
      ["t3", 3, "pending", null],
    ]);
    expect(tasks.map((r) => r.minutes)).toEqual([5, 10, 0]);
    const plan = await t.asUser<{ ok: boolean }>(
      a,
      "select local_day = (now() at time zone 'Asia/Jerusalem')::date as ok from public.daily_plans where id = $1",
      [id],
    );
    expect(plan).toEqual([{ ok: true }]);
  });

  it("returns the same plan on a second save and changes nothing", async () => {
    const [first] = await save(a, THREE);
    const [second] = await save(a, [
      { id: "x", kind: "due_review", minutes: 1 },
    ]);
    expect(second!.id).toBe(first!.id);
    const rows = await t.asUser<{ task_id: string }>(
      a,
      "select task_id from public.plan_tasks order by position",
    );
    expect(rows.map((r) => r.task_id)).toEqual(["t1", "t2", "t3"]);
  });

  it("saves an empty plan and ignores extra fields", async () => {
    await save(a, []);
    expect(await t.asUser(a, "select 1 from public.daily_plans")).toHaveLength(
      1,
    );
    await save(b, [{ id: "t1", kind: "due_review", minutes: 2, extra: "x" }]);
    expect(await t.asUser(b, "select 1 from public.plan_tasks")).toHaveLength(
      1,
    );
  });

  it.each([
    [
      "server_only_pending kind",
      [{ id: "t1", kind: "server_only_pending", minutes: 1 }],
    ],
    [
      "duplicate id",
      [
        { id: "t1", kind: "due_review", minutes: 1 },
        { id: "t1", kind: "due_review", minutes: 1 },
      ],
    ],
    ["negative minutes", [{ id: "t1", kind: "due_review", minutes: -1 }]],
  ])("rejects %s and saves no plan", async (_n, tasks) => {
    await expect(save(a, tasks)).rejects.toThrow();
    expect(
      await t.asAdmin("select 1 from public.daily_plans where user_id = $1", [
        a,
      ]),
    ).toHaveLength(0);
    expect(
      await t.asAdmin("select 1 from public.plan_tasks where user_id = $1", [
        a,
      ]),
    ).toHaveLength(0);
  });

  it.each([
    ["null", null],
    ["object", {}],
    ["blank id", [{ id: " ", kind: "due_review", minutes: 1 }]],
    ["fractional minutes", [{ id: "t", kind: "due_review", minutes: 1.5 }]],
    ["missing kind", [{ id: "t", minutes: 1 }]],
  ])("raises invalid_tasks for %s", async (_n, tasks) => {
    await expect(save(a, tasks)).rejects.toThrow(/invalid_tasks/);
  });

  it("requires a user", async () => {
    await expect(
      t.asAdmin("select public.save_daily_plan('[]'::jsonb)"),
    ).rejects.toThrow(/not_authenticated/);
  });
});

describe("complete_plan_task", () => {
  it("is idempotent and keeps the first completed_at", async () => {
    const [{ id }] = (await save(a, THREE)) as [{ id: string }];
    await t.asUser(a, "select public.complete_plan_task($1, 't1')", [id]);
    const [one] = await t.asUser<{ status: string; completed_at: string }>(
      a,
      "select status, completed_at::text from public.plan_tasks where task_id = 't1'",
    );
    expect(one!.status).toBe("done");
    await t.asUser(a, "select public.complete_plan_task($1, 't1')", [id]);
    const [two] = await t.asUser<{ status: string; completed_at: string }>(
      a,
      "select status, completed_at::text from public.plan_tasks where task_id = 't1'",
    );
    expect(two).toEqual(one);
  });

  it("hides data from other learners and gives not_found", async () => {
    const [{ id }] = (await save(a, THREE)) as [{ id: string }];
    await expect(
      t.asUser(b, "select public.complete_plan_task($1, 't1')", [id]),
    ).rejects.toThrow(/not_found/);
    await expect(
      t.asUser(a, "select public.complete_plan_task($1, 'nope')", [id]),
    ).rejects.toThrow(/not_found/);
    expect(await t.asUser(b, "select 1 from public.plan_tasks")).toHaveLength(
      0,
    );
    expect(await t.asUser(b, "select 1 from public.daily_plans")).toHaveLength(
      0,
    );
    const [row] = await t.asAdmin<{ status: string }>(
      "select status from public.plan_tasks where plan_id = $1 and task_id = 't1'",
      [id],
    );
    expect(row!.status).toBe("pending");
  });
});

describe("permissions", () => {
  it("denies anon selects and function calls", async () => {
    await expect(t.asAnon("select * from public.daily_plans")).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.asAnon("select * from public.plan_tasks")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.asAnon("select public.save_daily_plan('[]'::jsonb)"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select public.complete_plan_task(gen_random_uuid(), 'x')"),
    ).rejects.toThrow(/permission denied/);
  });

  it("denies direct writes by a learner", async () => {
    const [{ id }] = (await save(a, THREE)) as [{ id: string }];
    const denied = /permission denied/;
    await expect(
      t.asUser(
        a,
        "insert into public.daily_plans (user_id, local_day) values ($1, '2020-01-01')",
        [a],
      ),
    ).rejects.toThrow(denied);
    await expect(
      t.asUser(a, "update public.daily_plans set local_day = '2020-01-01'"),
    ).rejects.toThrow(denied);
    await expect(t.asUser(a, "delete from public.daily_plans")).rejects.toThrow(
      denied,
    );
    await expect(
      t.asUser(
        a,
        "insert into public.plan_tasks (plan_id, user_id, task_id, position, kind, minutes) values ($1, $2, 'z', 9, 'due_review', 1)",
        [id, a],
      ),
    ).rejects.toThrow(denied);
    await expect(
      t.asUser(a, "update public.plan_tasks set status = 'done'"),
    ).rejects.toThrow(denied);
    await expect(t.asUser(a, "delete from public.plan_tasks")).rejects.toThrow(
      denied,
    );
  });
});

describe("skill practice task kind", () => {
  it("accepts skill_practice and keeps refusing other kinds", async () => {
    const u = await t.createUser("skill-practice@example.com");
    const [r] = await save(u, [
      { id: "focus:a+b+c", kind: "skill_practice", minutes: 3 },
      { id: "t1", kind: "due_review", minutes: 3 },
    ]);
    expect(r!.id).toBeTruthy();
    const rows = await t.asAdmin<{ kind: string }>(
      "select kind from public.plan_tasks where plan_id = $1 order by position",
      [r!.id],
    );
    expect(rows.map((x) => x.kind)).toEqual(["skill_practice", "due_review"]);
    const v = await t.createUser("skill-practice-2@example.com");
    await expect(save(v, [{ id: "x", kind: "not_a_kind", minutes: 1 }])).rejects.toThrow();
    await expect(save(v, [{ id: "x", kind: "server_only_pending", minutes: 1 }])).rejects.toThrow();
  });
});
