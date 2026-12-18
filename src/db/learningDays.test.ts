// @vitest-environment node
import { copyFile, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

const MIGRATIONS = path.join(process.cwd(), "supabase", "migrations");
const NEW_FILE = "20261218000100_learning_days.sql";

let t: TestDb;
let a: string;
let b: string;
let n = 0;

const TASKS = [
  { id: "learn:s1", kind: "unassigned_new_sense", minutes: 6 },
  { id: "check:s2", kind: "matured_assigned_check", minutes: 3 },
];

const start = (u: string, after: number, tasks: unknown = TASKS) =>
  t.asUser<{ id: string }>(u, "select public.start_learning_day($1, $2::jsonb) as id", [
    after,
    JSON.stringify(tasks),
  ]);

type PlanJson = { id: string; seq: number; local_day: string; assessed_at: string | null; tasks: unknown[] };
const current = async (u: string) =>
  (await t.asUser<{ p: PlanJson | null }>(u, "select public.get_current_plan() as p"))[0]!.p;

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

beforeEach(async () => {
  n += 1;
  a = await t.createUser(`a${n}@example.com`);
  b = await t.createUser(`b${n}@example.com`);
});

afterAll(async () => {
  await t.close();
});

async function allocate(u: string, slot: string, family: string, phase = "initial") {
  const [o] = await t.asUser<{ id: string }>(
    u,
    "select public.allocate_opportunity($1, 1, $2, 1, 'recall', $3, $4, array['s1']) as id",
    [slot, `item-${slot}`, phase, family],
  );
  await t.asUser(u, "select public.submit_attempt($1, gen_random_uuid(), 'correct', 'knew', false)", [
    o!.id,
  ]);
}

describe("backfill", () => {
  it("numbers existing plans 1..n in date order", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "amirnet-mig-"));
    try {
      for (const name of await readdir(MIGRATIONS)) {
        if (name !== NEW_FILE && name < NEW_FILE) await copyFile(path.join(MIGRATIONS, name), path.join(dir, name));
      }
      await mkdir(dir, { recursive: true });
      const old = await createTestDb({ migrationsDir: dir });
      try {
        const u = await old.createUser("old@example.com");
        const v = await old.createUser("old2@example.com");
        await old.asAdmin(
          "insert into public.daily_plans (user_id, local_day) values ($1,'2026-12-03'),($1,'2026-12-01'),($1,'2026-12-02'),($2,'2026-12-05')",
          [u, v],
        );
        await old.db.exec(await readFile(path.join(MIGRATIONS, NEW_FILE), "utf8"));
        const rows = await old.asAdmin<{ user_id: string; local_day: string; seq: number }>(
          "select user_id, local_day::text as local_day, seq from public.daily_plans order by user_id, seq",
        );
        const mine = rows.filter((r) => r.user_id === u);
        expect(mine.map((r) => [r.local_day, r.seq])).toEqual([
          ["2026-12-01", 1],
          ["2026-12-02", 2],
          ["2026-12-03", 3],
        ]);
        expect(rows.find((r) => r.user_id === v)!.seq).toBe(1);
      } finally {
        await old.close();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("start_learning_day", () => {
  it("creates numbered days, several on one calendar date", async () => {
    const [d1] = await start(a, 0);
    const [d2] = await start(a, 1, [{ id: "x", kind: "due_review", minutes: 1 }]);
    expect(d2!.id).not.toBe(d1!.id);
    const days = await t.asUser<{ seq: number; same: boolean }>(
      a,
      "select seq, local_day = (now() at time zone 'Asia/Jerusalem')::date as same from public.daily_plans order by seq",
    );
    expect(days).toEqual([
      { seq: 1, same: true },
      { seq: 2, same: true },
    ]);
    const cur = await current(a);
    expect(cur!.seq).toBe(2);
    expect(cur!.tasks).toHaveLength(1);
    expect(cur!.assessed_at).toBeNull();
  });

  it("is idempotent for the same after_seq and keeps the first tasks", async () => {
    const [x] = await start(a, 0);
    const [y] = await start(a, 0, []);
    expect(y!.id).toBe(x!.id);
    expect((await current(a))!.tasks).toHaveLength(2);
  });

  it("is safe under concurrent calls", async () => {
    const results = await Promise.all([start(a, 0), start(a, 0), start(a, 0)]);
    expect(new Set(results.map((r) => r[0]!.id)).size).toBe(1);
    expect(await t.asUser(a, "select 1 from public.daily_plans")).toHaveLength(1);
  });

  it("rejects a stale or skipping after_seq", async () => {
    await start(a, 0);
    await start(a, 1);
    await expect(start(a, 0)).resolves.toBeDefined(); // day 1 exists: idempotent
    await expect(start(a, 5)).rejects.toThrow(/out_of_order/);
    await expect(start(a, 3)).rejects.toThrow(/out_of_order/);
    await expect(start(a, 2)).resolves.toBeDefined();
  });

  it("validates tasks", async () => {
    await expect(start(a, 0, [{ id: "", kind: "due_review", minutes: 1 }])).rejects.toThrow(
      /invalid_tasks/,
    );
    await expect(start(a, 0, { not: "array" })).rejects.toThrow(/invalid_tasks/);
  });

  it("accepts the new task kinds", async () => {
    await start(a, 0, [
      { id: "r", kind: "same_day_recall", minutes: 2 },
      { id: "d", kind: "day_assessment", minutes: 5 },
      { id: "p", kind: "spelling_practice", minutes: 3 },
      { id: "q", kind: "spelling_transfer", minutes: 3 },
    ]);
    expect((await current(a))!.tasks).toHaveLength(4);
  });
});

describe("reads and ownership", () => {
  it("get_current_plan is null without plans; reads are per learner", async () => {
    expect(await current(a)).toBeNull();
    await start(a, 0);
    expect(await current(b)).toBeNull();
    const [r] = await t.asUser<{ p: unknown }>(b, "select public.get_plan_by_seq(1) as p");
    expect(r!.p).toBeNull();
    const [m] = await t.asUser<{ p: PlanJson }>(a, "select public.get_plan_by_seq(1) as p");
    expect(m!.p.seq).toBe(1);
  });

  it("list_learning_days gives counts by status", async () => {
    const [{ id }] = (await start(a, 0)) as [{ id: string }];
    await t.asUser(a, "select public.complete_plan_task($1, 'learn:s1')", [id]);
    await start(a, 1, []);
    const [r] = await t.asUser<{ l: Record<string, unknown>[] }>(a, "select public.list_learning_days() as l");
    expect(r!.l.map((d) => [d.seq, d.pending, d.done])).toEqual([
      [1, 1, 1],
      [2, 0, 0],
    ]);
    const [o] = await t.asUser<{ l: unknown[] }>(b, "select public.list_learning_days() as l");
    expect(o!.l).toEqual([]);
  });

  it("mark_day_assessed is owner only and set once", async () => {
    const [{ id }] = (await start(a, 0)) as [{ id: string }];
    await expect(t.asUser(b, "select public.mark_day_assessed($1)", [id])).rejects.toThrow(/not_found/);
    await t.asUser(a, "select public.mark_day_assessed($1)", [id]);
    const first = (await current(a))!.assessed_at;
    expect(first).not.toBeNull();
    await t.asUser(a, "select public.mark_day_assessed($1)", [id]);
    expect((await current(a))!.assessed_at).toBe(first);
  });

  it("denies anon", async () => {
    await expect(t.asAnon("select public.get_current_plan()")).rejects.toThrow();
    await expect(t.asAnon("select public.start_learning_day(0, '[]'::jsonb)")).rejects.toThrow();
    await expect(t.asAnon("select public.list_seen_families()")).rejects.toThrow();
  });
});

describe("list_plan_attempts", () => {
  it("returns only that plan's attempts", async () => {
    const [{ id: p1 }] = (await start(a, 0)) as [{ id: string }];
    const [{ id: p2 }] = (await start(a, 1)) as [{ id: string }];
    await allocate(a, `${p1}:learn:s1|e1`, "f1");
    await allocate(a, `${p1}:learn:s1|e2`, "f2", "practice");
    await allocate(a, `${p2}:learn:s1|e1`, "f1");
    await allocate(a, "diag:x|e9", "f9");
    const [r1] = await t.asUser<{ l: Record<string, unknown>[] }>(
      a,
      "select public.list_plan_attempts($1) as l",
      [p1],
    );
    expect(r1!.l.map((x) => x.task_slot_id)).toEqual([`${p1}:learn:s1|e1`, `${p1}:learn:s1|e2`]);
    expect(r1!.l[1]).toMatchObject({
      family_id: "f2",
      phase: "practice",
      outcome: "correct",
      confidence: "knew",
      aided: false,
      sense_ids: ["s1"],
      evidence_type: "recall",
      item_id: `item-${p1}:learn:s1|e2`,
    });
    const [r2] = await t.asUser<{ l: unknown[] }>(a, "select public.list_plan_attempts($1) as l", [p2]);
    expect(r2!.l).toHaveLength(1);
    await expect(
      t.asUser(b, "select public.list_plan_attempts($1)", [p1]),
    ).rejects.toThrow(/not_found/);
  });
});

describe("list_seen_families", () => {
  it("includes families seen in any phase, only answered ones", async () => {
    await allocate(a, "s|e1", "f-initial");
    await allocate(a, "s|e2", "f-practice", "practice");
    await t.asUser(
      a,
      "select public.allocate_opportunity('s|e3', 1, 'i3', 1, 'recall', 'initial', 'f-unanswered', array['s1'])",
    );
    const [r] = await t.asUser<{ l: { sense_id: string; family_id: string }[] }>(
      a,
      "select public.list_seen_families() as l",
    );
    expect(r!.l).toEqual([
      { sense_id: "s1", family_id: "f-initial" },
      { sense_id: "s1", family_id: "f-practice" },
    ]);
    const [o] = await t.asUser<{ l: unknown[] }>(b, "select public.list_seen_families() as l");
    expect(o!.l).toEqual([]);
  });
});

describe("older functions", () => {
  it("save_daily_plan and get_plan keep working", async () => {
    const [x] = await t.asUser<{ id: string }>(a, "select public.save_daily_plan($1::jsonb) as id", [
      JSON.stringify(TASKS),
    ]);
    const [y] = await t.asUser<{ id: string }>(a, "select public.save_daily_plan('[]'::jsonb) as id");
    expect(y!.id).toBe(x!.id);
    const [g] = await t.asUser<{ p: PlanJson }>(
      a,
      "select public.get_plan((now() at time zone 'Asia/Jerusalem')::date) as p",
    );
    expect(g!.p.id).toBe(x!.id);
    expect(g!.p.seq).toBe(1);
  });

  it("get_plan returns the highest seq of the day; save_daily_plan then returns it", async () => {
    await start(a, 0);
    const [{ id: p2 }] = (await start(a, 1)) as [{ id: string }];
    const [g] = await t.asUser<{ p: PlanJson }>(
      a,
      "select public.get_plan((now() at time zone 'Asia/Jerusalem')::date) as p",
    );
    expect(g!.p.id).toBe(p2);
    const [s] = await t.asUser<{ id: string }>(a, "select public.save_daily_plan('[]'::jsonb) as id");
    expect(s!.id).toBe(p2);
  });
});
