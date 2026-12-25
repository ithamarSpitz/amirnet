// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;
let tables: string[] = [];
let views: string[] = [];
let closedTables: string[] = [];
let functions: { name: string; oid: number; sig: string }[] = [];

const PLAN = JSON.stringify([
  { id: "t1", kind: "due_review", minutes: 5 },
  { id: "t2", kind: "unassigned_new_skill", minutes: 10 },
]);

async function seed(user: string, slot: string) {
  await t.asUser(
    user,
    "select public.save_settings($1::date, $2::smallint, $3::time)",
    ["2027-06-01", 1, "20:00"],
  );
  const opp = await t.asUser<{ id: string }>(
    user,
    "select public.allocate_opportunity($1,$2,$3,$4,$5,$6,$7,$8) as id",
    [slot, 1, "item-1", 1, "recall", "initial", "fam-1", ["s1", "s2"]],
  );
  await t.asUser(user, "select * from public.submit_attempt($1,$2,$3,$4,$5)", [
    opp[0]!.id,
    randomUUID(),
    "correct",
    "knew",
    false,
  ]);
  const plan = await t.asUser<{ id: string }>(
    user,
    "select public.save_daily_plan($1::jsonb) as id",
    [PLAN],
  );
  await t.asUser(user, "select public.complete_plan_task($1, 't1')", [
    plan[0]!.id,
  ]);
  const slot2 = `${plan[0]!.id}:t1|x`;
  const wrong = await t.asUser<{ id: string }>(
    user,
    "select public.allocate_opportunity($1,$2,$3,$4,$5,$6,$7,$8) as id",
    [slot2, 1, "item-2", 1, "recall", "practice", "fam-2", ["s3"]],
  );
  await t.asUser(user, "select * from public.submit_attempt($1,$2,$3,$4,$5)", [
    wrong[0]!.id,
    randomUUID(),
    "incorrect",
    null,
    false,
  ]);
  await t.asUser(user, "select public.record_spelling_error($1, array['vowel'], false)", [
    wrong[0]!.id,
  ]);
  await t.asUser(user, "select * from public.record_unlock('switzerland')");
  const sim = await t.asUser<{ session_id: string }>(
    user,
    "select * from public.start_simulation('practice', 'p1', 1, 1, 'alg')",
  );
  const sid = sim[0]!.session_id;
  await t.asUser(
    user,
    "select * from public.open_section($1, 1, 'sim-sc-l2-1', 'sc', 2, 20)",
    [sid],
  );
  await t.asUser(
    user,
    "select public.save_sim_answer($1, 1, 'q1', 0, 'correct', false)",
    [sid],
  );
  await t.asUser(user, "select public.pause_simulation($1)", [sid]);
  const fix = await t.asUser<{ id: string }>(
    user,
    "select public.submit_fix_report('bug', 'broken', null) as id",
  );
  await t.asUser(user, "select public.add_fix_comment($1, 'more', null)", [fix[0]!.id]);
}

beforeAll(async () => {
  // Avoid competing with the harness suite's fixed five-second PGlite tests.
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  const { createTestDb } = await import("./testing/harness.ts");
  t = await createTestDb();
  const rel = async (kind: string) =>
    (
      await t.asAdmin<{ n: string }>(
        `select c.relname as n from pg_class c join pg_namespace s on s.oid = c.relnamespace
         where s.nspname = 'public' and c.relkind = '${kind}' order by 1`,
      )
    ).map((r) => r.n);
  tables = await rel("r");
  closedTables = [];
  for (const n of tables) {
    const [r] = await t.asAdmin<{ ok: boolean }>(
      "select has_table_privilege('authenticated', $1, 'select') as ok",
      [`public."${n}"`],
    );
    if (!r!.ok) closedTables.push(n);
  }
  closedTables.sort();
  views = await rel("v");
  functions = await t.asAdmin<{ name: string; oid: number; sig: string }>(
    `select p.proname as name, p.oid::int as oid, p.oid::regprocedure::text as sig
       from pg_proc p join pg_namespace s on s.oid = p.pronamespace
       where s.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
       order by 3`,
  );
  a = await t.createUser("a@example.com");
  b = await t.createUser("b@example.com");
  await seed(a, "slot-sec");
  await seed(b, "slot-sec");
}, 90_000);

afterAll(async () => {
  await t?.close();
});

const q = (n: string) => `public."${n}"`;

describe("catalog", () => {
  it("finds objects to check", () => {
    expect(tables.length).toBeGreaterThan(0);
    expect(views.length).toBeGreaterThan(0);
    expect(functions.length).toBeGreaterThan(0);
  });
});

describe("row-level security", () => {
  it("is enabled on every table", async () => {
    const rows = await t.asAdmin<{ n: string; rls: boolean }>(
      `select c.relname as n, c.relrowsecurity as rls from pg_class c
       join pg_namespace s on s.oid = c.relnamespace
       where s.nspname = 'public' and c.relkind = 'r'`,
    );
    for (const r of rows)
      expect(r.rls, `table ${r.n}: RLS disabled`).toBe(true);
  });

  it("makes every view security_invoker", async () => {
    const rows = await t.asAdmin<{ n: string; opts: string[] | null }>(
      `select c.relname as n, c.reloptions as opts from pg_class c
       join pg_namespace s on s.oid = c.relnamespace
       where s.nspname = 'public' and c.relkind = 'v'`,
    );
    for (const r of rows) {
      const ok = (r.opts ?? []).some((o) =>
        /^security_invoker=(true|on)$/.test(o),
      );
      expect(ok, `view ${r.n}: security_invoker not set`).toBe(true);
    }
  });
});

describe("privileges", () => {
  it("gives anon nothing", async () => {
    for (const n of [...tables, ...views]) {
      for (const p of ["select", "insert", "update", "delete"]) {
        const [r] = await t.asAdmin<{ ok: boolean }>(
          "select has_table_privilege('anon', $1, $2) as ok",
          [q(n), p],
        );
        expect(r!.ok, `anon has ${p} on ${n}`).toBe(false);
      }
    }
    for (const f of functions) {
      const [r] = await t.asAdmin<{ ok: boolean }>(
        "select has_function_privilege('anon', $1::oid, 'execute') as ok",
        [f.oid],
      );
      expect(r!.ok, `anon can execute ${f.sig}`).toBe(false);
    }
  });

  it("gives authenticated no direct writes on tables", async () => {
    for (const n of tables) {
      for (const p of ["insert", "update", "delete"]) {
        const [r] = await t.asAdmin<{ ok: boolean }>(
          "select has_table_privilege('authenticated', $1, $2) as ok",
          [q(n), p],
        );
        expect(r!.ok, `authenticated has ${p} on ${n}`).toBe(false);
      }
    }
  });
});

describe("functions", () => {
  it("are security definer with a fixed search_path", async () => {
    for (const f of functions) {
      const [r] = await t.asAdmin<{ definer: boolean; cfg: string[] | null }>(
        "select prosecdef as definer, proconfig as cfg from pg_proc where oid = $1::oid",
        [f.oid],
      );
      expect(r!.definer, `function ${f.sig}: not security definer`).toBe(true);
      const ok = (r!.cfg ?? []).some((c) => c.startsWith("search_path="));
      expect(ok, `function ${f.sig}: search_path not set`).toBe(true);
    }
  });
});

describe("isolation", () => {
  it("closes exactly the draft tables to direct select", () => {
    expect(closedTables).toEqual([
      "draft_keys",
      "draft_versions",
      "drafts",
      "spelling_error_counts",
      "spelling_errors",
    ]);
  });

  it("splits every table and view between the two learners", async () => {
    const open = (n: string) => !closedTables.includes(n);
    for (const n of [...tables.filter(open), ...views]) {
      const sql = `select count(*)::int as c from ${q(n)}`;
      const [total] = await t.asAdmin<{ c: number }>(sql);
      const [ca] = await t.asUser<{ c: number }>(a, sql);
      const [cb] = await t.asUser<{ c: number }>(b, sql);
      expect(ca!.c, `${n}: learner A sees no rows`).toBeGreaterThan(0);
      expect(cb!.c, `${n}: learner B sees no rows`).toBeGreaterThan(0);
      expect(ca!.c + cb!.c, `${n}: A + B rows differ from admin total`).toBe(
        total!.c,
      );
    }
  });
});
