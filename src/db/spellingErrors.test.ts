// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;
let n = 0;
let plan: string;

type Recent = {
  opportunityId: string;
  senseId: string;
  planId: string;
  localDay: string;
  source: string;
  aided: boolean;
  categories: string[];
  typo: boolean;
};
type Count = {
  planId: string;
  source: string;
  aided: boolean;
  typo: boolean;
  category: string;
  n: number;
};
type Listed = { recent: Recent[]; counts: Count[] };

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(async () => {
  await t.close();
});

async function setNow(iso: string | null) {
  await t.asAdmin(
    iso
      ? `create or replace function public.spelling_now() returns timestamptz language sql stable as $$ select '${iso}'::timestamptz $$`
      : "create or replace function public.spelling_now() returns timestamptz language sql volatile as $$ select clock_timestamp() $$",
  );
}

beforeEach(async () => {
  await setNow(null);
  await t.asAdmin("delete from public.spelling_errors");
  await t.asAdmin("delete from public.spelling_error_counts");
  n += 1;
  a = await t.createUser(`sa${n}@example.com`);
  b = await t.createUser(`sb${n}@example.com`);
  plan = await newPlan(a);
});

async function newPlan(u: string): Promise<string> {
  const [r] = await t.asUser<{ id: string }>(
    u,
    "select public.start_learning_day(0, $1::jsonb) as id",
    [JSON.stringify([{ id: "t", kind: "due_review", minutes: 1 }])],
  );
  return r!.id;
}

let ord = 0;
async function attempt(
  u: string,
  o: {
    slot?: string;
    item?: string;
    outcome?: string;
    evidence?: string;
    aided?: boolean;
    at?: string | null;
    plan?: string;
  } = {},
): Promise<string> {
  ord += 1;
  const [r] = await t.asUser<{ id: string }>(
    u,
    "select public.allocate_opportunity($1, $2, $3, 1, $4, 'practice', 'fam', array['s1','s2']) as id",
    [
      o.slot ?? `${o.plan ?? plan}:t|x`,
      ord,
      o.item ?? "item-1",
      o.evidence ?? "recall",
    ],
  );
  if (o.outcome !== "none") {
    await t.asUser(u, "select public.submit_attempt($1, $2, $3, null, $4)", [
      r!.id,
      randomUUID(),
      o.outcome ?? "incorrect",
      o.aided ?? false,
    ]);
    if (o.at) {
      await t.asAdmin(
        "update public.attempts set submitted_at = $2 where opportunity_id = $1",
        [r!.id, o.at],
      );
    }
  }
  return r!.id;
}

const record = (
  u: string,
  id: string,
  cats: string[] = ["vowel", "phonetic"],
  typo = false,
) =>
  t.asUser(u, "select public.record_spelling_error($1, $2::text[], $3)", [
    id,
    cats,
    typo,
  ]);
const list = async (u: string) =>
  (
    await t.asUser<{ l: Listed }>(
      u,
      "select public.list_spelling_errors() as l",
    )
  )[0]!.l;
const purge = async () =>
  (
    await t.asAdmin<{ c: number }>(
      "select public.purge_spelling_details() as c",
    )
  )[0]!.c;
const total = async () =>
  (
    await t.asAdmin<{ c: number }>(
      "select count(*)::int as c from public.spelling_errors",
    )
  )[0]!.c;

describe("record and list", () => {
  it("fills source, sense, plan and aided on the server", async () => {
    const s1 = await attempt(a, { aided: true });
    const s2 = await attempt(a, { item: "gen:spell-practice:w1" });
    const s3 = await attempt(a, { item: "gen:spell-transfer:w1" });
    await record(a, s1, ["phonetic", "vowel", "vowel"]);
    await record(a, s2);
    await record(a, s3, ["other"], true);
    const l = await list(a);
    expect(l.recent).toHaveLength(3);
    const by = (id: string) => l.recent.find((r) => r.opportunityId === id)!;
    expect(by(s1)).toMatchObject({
      senseId: "s1",
      planId: plan,
      source: "study",
      aided: true,
      typo: false,
      categories: ["phonetic", "vowel"],
    });
    expect(by(s1).localDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(by(s2)).toMatchObject({ source: "spell_practice", aided: false });
    expect(by(s3)).toMatchObject({
      source: "spell_transfer",
      typo: true,
      categories: ["other"],
    });
    expect(Object.keys(by(s1)).sort()).toEqual([
      "aided",
      "categories",
      "localDay",
      "opportunityId",
      "planId",
      "senseId",
      "source",
      "typo",
    ]);
    expect(l.counts).toEqual([]);
    expect(await list(b)).toEqual({ recent: [], counts: [] });
  });

  it("does nothing on a second call", async () => {
    const id = await attempt(a);
    await record(a, id);
    await record(a, id, ["other"], true);
    const l = await list(a);
    expect(l.recent).toHaveLength(1);
    expect(l.recent[0]).toMatchObject({
      categories: ["vowel", "phonetic"].sort((x, y) => (x < y ? -1 : 1)),
      typo: false,
    });
  });
});

describe("refusals", () => {
  it("refuses another user, a correct attempt, comprehension, missing attempt", async () => {
    const id = await attempt(a);
    await expect(record(b, id)).rejects.toThrow(/not_found/);
    await expect(record(a, randomUUID())).rejects.toThrow(/not_found/);
    await expect(
      record(a, await attempt(a, { outcome: "correct" })),
    ).rejects.toThrow(/invalid_input/);
    await expect(
      record(a, await attempt(a, { evidence: "comprehension" })),
    ).rejects.toThrow(/invalid_input/);
    await expect(
      record(a, await attempt(a, { outcome: "none" })),
    ).rejects.toThrow(/not_found/);
    expect(await total()).toBe(0);
  });

  it("refuses invalid categories, an empty list and null", async () => {
    const id = await attempt(a);
    await expect(record(a, id, ["bogus"])).rejects.toThrow(/invalid_input/);
    await expect(record(a, id, ["vowel", "bogus"])).rejects.toThrow(
      /invalid_input/,
    );
    await expect(record(a, id, [])).rejects.toThrow(/invalid_input/);
    await expect(
      t.asUser(a, "select public.record_spelling_error($1, null, false)", [id]),
    ).rejects.toThrow(/invalid_input/);
    expect(await total()).toBe(0);
  });

  it("refuses slots without a plan prefix of the caller's", async () => {
    await expect(
      record(a, await attempt(a, { slot: "diagnosis|1|x" })),
    ).rejects.toThrow(/not_found/);
    await expect(
      record(a, await attempt(a, { slot: "nocolon" })),
    ).rejects.toThrow(/not_found/);
    await expect(
      record(a, await attempt(a, { slot: `${randomUUID()}:t|x` })),
    ).rejects.toThrow(/not_found/);
    const other = await newPlan(b);
    await expect(
      record(a, await attempt(a, { slot: `${other}:t|x` })),
    ).rejects.toThrow(/not_found/);
    expect(await total()).toBe(0);
  });

  it("refuses an attempt submitted 720 hours ago or more", async () => {
    const id = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    await setNow("2027-01-30T23:59:59Z");
    await record(a, id);
    const id2 = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    await setNow("2027-01-31T00:00:00Z");
    await expect(record(a, id2)).rejects.toThrow(/expired/);
  });
});

describe("expiry and purge", () => {
  it("a row recorded late still expires 720 hours after the attempt", async () => {
    const id = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    await setNow("2027-01-20T00:00:00Z");
    await record(a, id);
    const [r] = await t.asAdmin<{ created_at: Date }>(
      "select created_at from public.spelling_errors",
    );
    expect(r!.created_at.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    await setNow("2027-01-30T23:59:59Z");
    expect((await list(a)).recent).toHaveLength(1);
    await setNow("2027-01-31T00:00:00Z");
    expect((await list(a)).recent).toHaveLength(0);
  });

  it("shows an expired row only inside counts, before any purge", async () => {
    const id = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    const id2 = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    await setNow("2027-01-02T00:00:00Z");
    await record(a, id, ["vowel", "phonetic"]);
    await record(a, id2, ["vowel"]);
    await setNow("2027-02-05T00:00:00Z");
    const l = await list(a);
    expect(l.recent).toEqual([]);
    const get = (c: string) => l.counts.find((x) => x.category === c)?.n;
    expect(get("all")).toBe(2);
    expect(get("vowel")).toBe(2);
    expect(get("phonetic")).toBe(1);
    expect(
      l.counts.every((x) => x.planId === plan && x.source === "study"),
    ).toBe(true);
    expect(await total()).toBe(2);
    expect(JSON.stringify(l)).not.toContain(id);
    expect(JSON.stringify(l)).not.toContain("s1");
  });

  it("purge folds, deletes, counts, and merges into existing counts", async () => {
    const x1 = await attempt(a, { at: "2027-01-01T00:00:00Z" });
    await setNow("2027-01-02T00:00:00Z");
    await record(a, x1, ["vowel", "phonetic"]);
    const live = await attempt(a, { at: "2027-03-01T00:00:00Z" });
    await setNow("2027-03-02T00:00:00Z");
    await record(a, live, ["vowel"]);
    await setNow("2027-02-05T00:00:00Z");
    const before = (await list(a)).counts;
    expect(await purge()).toBe(1);
    expect(await purge()).toBe(0);
    expect(await total()).toBe(1);
    expect((await list(a)).counts).toEqual(before);
    // later batch merges
    const x2 = await attempt(a, { at: "2027-02-01T00:00:00Z" });
    await setNow("2027-02-06T00:00:00Z");
    await record(a, x2, ["vowel"]);
    await setNow("2027-04-05T00:00:00Z");
    expect(await purge()).toBe(2);
    const l = await list(a);
    expect(l.recent).toEqual([]);
    expect(l.counts.find((c) => c.category === "all")!.n).toBe(3);
    expect(l.counts.find((c) => c.category === "vowel")!.n).toBe(3);
    expect(l.counts.find((c) => c.category === "phonetic")!.n).toBe(1);
    expect(await total()).toBe(0);
    expect(JSON.stringify(l)).not.toContain(x1);
  });

  it("is refused for authenticated users and anon", async () => {
    await expect(
      t.asUser(a, "select public.purge_spelling_details()"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select public.purge_spelling_details()"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(a, "select * from public.spelling_errors"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(a, "select * from public.spelling_error_counts"),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("plans and attempts", () => {
  it("list_plan_attempts returns opportunityId", async () => {
    const id = await attempt(a);
    const [r] = await t.asUser<{
      l: { opportunity_id: string; task_slot_id: string }[];
    }>(a, "select public.list_plan_attempts($1) as l", [plan]);
    expect(r!.l).toHaveLength(1);
    expect(r!.l[0]!.opportunity_id).toBe(id);
  });

  it("accepts the two new task kinds", async () => {
    const [r] = await t.asUser<{ id: string }>(
      b,
      "select public.start_learning_day(0, $1::jsonb) as id",
      [
        JSON.stringify([
          { id: "p", kind: "spelling_practice", minutes: 3 },
          { id: "q", kind: "spelling_transfer", minutes: 3 },
        ]),
      ],
    );
    expect(r!.id).toBeTruthy();
    const [s] = await t.asUser<{ id: string }>(
      b,
      "select public.save_daily_plan($1::jsonb) as id",
      [JSON.stringify([{ id: "p", kind: "spelling_practice", minutes: 3 }])],
    );
    expect(s!.id).toBe(r!.id);
  });
});
