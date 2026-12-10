// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;

const ALLOC =
  "select public.allocate_opportunity($1,$2,$3,$4,$5,$6,$7,$8) as id";
function allocArgs(
  slot: string,
  phase = "initial",
  senses: string[] = ["s1", "s2"],
) {
  return [slot, 1, "item-1", 1, "recall", phase, "fam-1", senses];
}
const SUBMIT = "select * from public.submit_attempt($1,$2,$3,$4,$5)";

async function alloc(
  user: string,
  slot: string,
  phase?: string,
  senses?: string[],
) {
  const rows = await t.asUser<{ id: string }>(
    user,
    ALLOC,
    allocArgs(slot, phase, senses),
  );
  return rows[0]!.id;
}

beforeAll(async () => {
  // Avoid competing with the harness suite's fixed five-second PGlite tests.
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  const { createTestDb } = await import("./testing/harness.ts");
  t = await createTestDb();
  a = await t.createUser("a@example.com");
  b = await t.createUser("b@example.com");
}, 60_000);
afterAll(async () => {
  await t.close();
});

describe("allocate_opportunity", () => {
  it("returns the same id for the same slot and a different id for another learner", async () => {
    const one = await alloc(a, "slot-alloc");
    const two = await alloc(a, "slot-alloc");
    const other = await alloc(b, "slot-alloc");
    expect(two).toBe(one);
    expect(other).not.toBe(one);
  });

  it("keeps the first call's item fields and uses the Jerusalem date", async () => {
    const id = await alloc(a, "slot-first");
    await t.asUser(a, ALLOC, [
      "slot-first",
      1,
      "item-2",
      2,
      "comprehension",
      "delayed",
      "fam-2",
      ["x"],
    ]);
    const rows = await t.asUser<{ item_id: string; same_day: boolean }>(
      a,
      `select item_id, local_day = (now() at time zone 'Asia/Jerusalem')::date as same_day
       from public.opportunities where id = $1`,
      [id],
    );
    expect(rows).toEqual([{ item_id: "item-1", same_day: true }]);
  });
});

describe("submit_attempt", () => {
  it("stores server time and is idempotent per operation_id", async () => {
    const opp = await alloc(a, "slot-submit");
    const op = randomUUID();
    const args = [opp, op, "correct", "knew", false];
    const first = await t.asUser<{ id: string; submitted_at: Date }>(
      a,
      SUBMIT,
      args,
    );
    const again = await t.asUser<{ id: string; submitted_at: Date }>(
      a,
      SUBMIT,
      args,
    );
    expect(again).toEqual(first);
    const count = await t.asUser<{ n: number }>(
      a,
      "select count(*)::int as n from public.attempts where opportunity_id = $1",
      [opp],
    );
    expect(count[0]!.n).toBe(1);
    const diff = await t.asAdmin<{ same: boolean }>(
      "select submitted_at = (select max(submitted_at) from public.attempts) as same from public.attempts where operation_id = $1",
      [op],
    );
    expect(diff[0]!.same).toBe(true);
    expect(
      Math.abs(first[0]!.submitted_at.getTime() - Date.now()),
    ).toBeLessThan(60_000);
  });

  it("rejects a new operation_id on an answered opportunity", async () => {
    const opp = await alloc(a, "slot-answered");
    await t.asUser(a, SUBMIT, [opp, randomUUID(), "correct", null, false]);
    await expect(
      t.asUser(a, SUBMIT, [opp, randomUUID(), "incorrect", null, false]),
    ).rejects.toThrow(/already_answered/);
  });

  it("rejects an operation_id reused on another opportunity", async () => {
    const o1 = await alloc(a, "slot-op1");
    const o2 = await alloc(a, "slot-op2");
    const op = randomUUID();
    await t.asUser(a, SUBMIT, [o1, op, "correct", null, false]);
    await expect(
      t.asUser(a, SUBMIT, [o2, op, "correct", null, false]),
    ).rejects.toThrow(/operation_conflict/);
  });

  it("rejects invalid outcomes", async () => {
    const opp = await alloc(a, "slot-bad");
    await expect(
      t.asUser(a, SUBMIT, [opp, randomUUID(), "bogus", null, false]),
    ).rejects.toThrow();
  });
});

describe("isolation", () => {
  it("hides one learner's data from another", async () => {
    const opp = await alloc(a, "slot-iso");
    await t.asUser(a, SUBMIT, [opp, randomUUID(), "correct", "knew", false]);
    const fresh = await t.createUser("fresh@example.com");
    await expect(
      t.asUser(fresh, SUBMIT, [opp, randomUUID(), "correct", "knew", false]),
    ).rejects.toThrow(/not_found/);
    // The fresh learner owns nothing, so every table and the view must be empty.
    for (const rel of ["opportunities", "attempts", "evidence_events"]) {
      expect(await t.asUser(fresh, `select * from public.${rel}`)).toEqual([]);
    }
  });

  it("requires authentication for the functions", async () => {
    await expect(t.asAnon(ALLOC, allocArgs("slot-anon"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.asAnon(SUBMIT, [randomUUID(), randomUUID(), "correct", null, false]),
    ).rejects.toThrow(/permission denied/);
  });

  it("denies anon selects and learner writes", async () => {
    for (const rel of ["opportunities", "attempts", "evidence_events"]) {
      await expect(t.asAnon(`select * from public.${rel}`)).rejects.toThrow(
        /permission denied/,
      );
    }
    const opp = await alloc(a, "slot-write");
    await t.asUser(a, SUBMIT, [opp, randomUUID(), "correct", null, false]);
    for (const rel of ["opportunities", "attempts"]) {
      await expect(t.asUser(a, `delete from public.${rel}`)).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      t.asUser(a, "update public.opportunities set item_id = 'z'"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(a, "update public.attempts set outcome = 'correct'"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(
        a,
        `insert into public.opportunities (user_id, local_day, task_slot_id, attempt_ordinal, item_id,
           item_version, evidence_type, phase, family_id, sense_ids)
         values ($1, current_date, 'x', 1, 'i', 1, 'recall', 'initial', 'f', '{s}')`,
        [a],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(
        a,
        `insert into public.attempts (opportunity_id, user_id, operation_id, outcome, aided)
         values ($1, $2, $3, 'correct', false)`,
        [opp, a, randomUUID()],
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("evidence_events", () => {
  it("yields one row per sense for initial, none for practice or unanswered", async () => {
    const c = await t.createUser("c@example.com");
    const init = await alloc(c, "slot-ev", "initial", ["s1", "s2"]);
    const prac = await alloc(c, "slot-prac", "practice", ["s9"]);
    await alloc(c, "slot-open", "initial", ["s7"]);
    const [att] = await t.asUser<{ id: string }>(c, SUBMIT, [
      init,
      randomUUID(),
      "assisted",
      "guessed",
      true,
    ]);
    await t.asUser(c, SUBMIT, [prac, randomUUID(), "correct", "knew", false]);
    const rows = await t.asUser(
      c,
      "select * from public.evidence_events order by sense_id",
    );
    expect(rows).toHaveLength(2);
    expect(rows).toMatchObject([
      {
        id: att!.id,
        user_id: c,
        sense_id: "s1",
        phase: "initial",
        evidence_type: "recall",
        outcome: "assisted",
        confidence: "guessed",
        aided: true,
        item_family_id: "fam-1",
        item_valid: true,
      },
      { id: att!.id, sense_id: "s2" },
    ]);
  });
});
