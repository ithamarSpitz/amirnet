// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

const SELECT_SQL =
  "select exam_date::text as exam_date, simulation_weekday, reminder_time::text as reminder_time, time_zone, setup_completed_at::text as completed, updated_at::text as updated from public.learner_settings";
const SAVE_SQL = "select public.save_settings($1::date, $2::smallint, $3::time)";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(async () => {
  await t.close();
});

describe("learner_settings", () => {
  it("saves and reads back values, hidden from other learners", async () => {
    const a = await t.createUser("a@example.com");
    const b = await t.createUser("b@example.com");
    await t.asUser(a, SAVE_SQL, ["2027-03-01", 5, "19:30"]);
    const rows = await t.asUser<Record<string, unknown>>(a, SELECT_SQL);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      exam_date: "2027-03-01",
      simulation_weekday: 5,
      reminder_time: "19:30:00",
      time_zone: "Asia/Jerusalem",
    });
    expect(await t.asUser(b, SELECT_SQL)).toEqual([]);
  });

  it("updates on a later save, keeping setup_completed_at", async () => {
    const a = await t.createUser("c@example.com");
    await t.asUser(a, SAVE_SQL, ["2027-03-01", 5, "19:30"]);
    const [before] = await t.asUser<{ completed: string; updated: string }>(a, SELECT_SQL);
    await t.asUser(a, SAVE_SQL, [null, 2, "08:00"]);
    const after = await t.asUser<Record<string, unknown>>(a, SELECT_SQL);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      exam_date: null,
      simulation_weekday: 2,
      reminder_time: "08:00:00",
      completed: before!.completed,
    });
    expect(Date.parse(after[0]!.updated as string)).toBeGreaterThanOrEqual(
      Date.parse(before!.updated),
    );
  });

  it("rejects null weekday or reminder time and writes nothing", async () => {
    const a = await t.createUser("d@example.com");
    await expect(t.asUser(a, SAVE_SQL, [null, null, "19:30"])).rejects.toThrow(/missing_setting/);
    await expect(t.asUser(a, SAVE_SQL, [null, 3, null])).rejects.toThrow(/missing_setting/);
    expect(await t.asUser(a, SELECT_SQL)).toEqual([]);
  });

  it("rejects weekday 7 and writes nothing", async () => {
    const a = await t.createUser("e@example.com");
    await expect(t.asUser(a, SAVE_SQL, [null, 7, "19:30"])).rejects.toThrow();
    expect(await t.asUser(a, SELECT_SQL)).toEqual([]);
  });

  it("denies anon and direct writes", async () => {
    const a = await t.createUser("f@example.com");
    await expect(t.asAnon(SELECT_SQL)).rejects.toThrow(/permission denied/);
    await expect(t.asAnon(SAVE_SQL, [null, 1, "09:00"])).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(
        a,
        "insert into public.learner_settings (user_id, simulation_weekday, reminder_time) values ($1, 1, '09:00')",
        [a],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(a, "update public.learner_settings set simulation_weekday = 2"),
    ).rejects.toThrow(/permission denied/);
    await expect(t.asUser(a, "delete from public.learner_settings")).rejects.toThrow(
      /permission denied/,
    );
  });
});
