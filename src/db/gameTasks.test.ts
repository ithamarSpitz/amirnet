// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let n = 0;

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
beforeEach(async () => {
  n += 1;
  a = await t.createUser(`g${n}@example.com`);
});
afterAll(async () => {
  await t.close();
});

const start = (tasks: unknown) =>
  t.asUser<{ id: string }>(a, "select public.start_learning_day(0, $1::jsonb) as id", [
    JSON.stringify(tasks),
  ]);

describe("game task kind", () => {
  it("accepts a game task and reads it back", async () => {
    await start([
      { id: "g", kind: "game", minutes: 4 },
      { id: "d", kind: "due_review", minutes: 3 },
    ]);
    const [r] = await t.asUser<{ p: { tasks: { kind: string }[] } }>(
      a,
      "select public.get_current_plan() as p",
    );
    expect(r!.p.tasks.map((x) => x.kind)).toContain("game");
  });

  it("still refuses an unknown kind", async () => {
    await expect(start([{ id: "x", kind: "not_a_kind", minutes: 1 }])).rejects.toThrow();
  });
});
