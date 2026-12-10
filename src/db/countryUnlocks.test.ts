// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;

beforeEach(async () => {
  t = await createTestDb();
  a = await t.createUser("a@example.com");
  b = await t.createUser("b@example.com");
});

afterEach(async () => {
  await t.close();
});

const record = (user: string, country: string) =>
  t.asUser<{ user_id: string; country_id: string; unlocked_at: Date }>(
    user,
    "select * from public.record_unlock($1)",
    [country],
  );

describe("country_unlocks", () => {
  it("records a country once and keeps its first time", async () => {
    const [first] = await record(a, "switzerland");
    const [second] = await record(a, "switzerland");
    expect(second!.unlocked_at).toEqual(first!.unlocked_at);
    const rows = await t.asUser(a, "select * from public.country_unlocks");
    expect(rows).toHaveLength(1);
  });

  it("rejects an unknown country and writes nothing", async () => {
    await expect(record(a, "france")).rejects.toThrow();
    expect(await t.asAdmin("select * from public.country_unlocks")).toEqual([]);
  });

  it("hides unlocks from other learners", async () => {
    await record(a, "switzerland");
    expect(await t.asUser(b, "select * from public.country_unlocks")).toEqual([]);
  });

  it("blocks update and delete", async () => {
    await record(a, "switzerland");
    await expect(
      t.asUser(a, "update public.country_unlocks set country_id = 'italy'"),
    ).rejects.toThrow(/permission denied/);
    await expect(t.asUser(a, "delete from public.country_unlocks")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.asAdmin("update public.country_unlocks set unlocked_at = now()"),
    ).rejects.toThrow(/unlock_log_append_only/);
  });

  it("rejects anon and cascades on auth user delete", async () => {
    await expect(t.asAnon("select * from public.country_unlocks")).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.asAnon("select * from public.record_unlock('japan')")).rejects.toThrow(
      /permission denied/,
    );
    await record(a, "japan");
    await record(b, "japan");
    await t.asAdmin("delete from auth.users where id = $1", [a]);
    const rows = await t.asAdmin<{ user_id: string }>("select user_id from public.country_unlocks");
    expect(rows).toEqual([{ user_id: b }]);
  });
});
