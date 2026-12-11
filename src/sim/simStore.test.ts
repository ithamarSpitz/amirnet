// @vitest-environment node
import { afterAll, describe, expect, it } from "vitest";
import { StoreError } from "../data/learningStore";
import { mapError, type DbClient } from "../data/supabaseStore";
import type { TestDb } from "../db/testing/harness.ts";
import { createMemorySimState, createMemorySimStore } from "./memorySimStore";
import type { SimStore } from "./simStore";
import { createSupabaseSimStore } from "./supabaseSimStore";

const T0 = new Date("2027-01-01T10:00:00.000Z");
const MIN = 60_000;
const at = (ms: number) => new Date(T0.getTime() + ms);
const UNKNOWN = "00000000-0000-4000-8000-000000000000";

type Clock = { t: Date };
type Env = { clock: Clock; store(): SimStore };

let dbPromise: Promise<TestDb> | null = null;
let n = 0;
let lastNow = "";
function getDb() {
  dbPromise ??= import("../db/testing/harness.ts").then((m) =>
    m.createTestDb(),
  );
  return dbPromise;
}
afterAll(async () => {
  if (dbPromise) await (await dbPromise).close();
});

// DbClient over PGlite: rpc calls the SQL functions by named arguments as one user,
// and the test clock replaces sim_now() before every call.
function pgClient(t: TestDb, user: string, clock: Clock): DbClient {
  async function sync() {
    const iso = clock.t.toISOString();
    if (iso === lastNow) return;
    await t.asAdmin(
      `create or replace function public.sim_now() returns timestamptz
       language sql stable as $$ select '${iso}'::timestamptz $$`,
    );
    lastNow = iso;
  }
  type Res = {
    data: unknown;
    error: { code?: string; message: string } | null;
  };
  const wrap = async (run: () => Promise<unknown>): Promise<Res> => {
    try {
      return { data: await run(), error: null };
    } catch (e) {
      const err = e as { code?: string; message?: string };
      return {
        data: null,
        error: { code: err.code, message: err.message ?? "" },
      };
    }
  };
  return {
    rpc: (fn, args = {}) =>
      wrap(async () => {
        await sync();
        const keys = Object.keys(args);
        const call = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
        const out = await t.asUser<Record<string, unknown>>(
          user,
          `select * from public.${fn}(${call})`,
          keys.map((k) => args[k]),
        );
        const first = out[0];
        if (first && Object.keys(first).length === 1 && fn in first)
          return first[fn];
        return out;
      }),
    from: (table) => ({
      select: () => wrap(() => t.asUser(user, `select * from public.${table}`)),
    }),
  };
}

const kinds: [string, () => Promise<Env>][] = [
  [
    "memory",
    async () => {
      const clock = { t: T0 };
      const state = createMemorySimState();
      return {
        clock,
        store: () => createMemorySimStore({ now: () => clock.t, state }),
      };
    },
  ],
  [
    "supabase over PGlite",
    async () => {
      const t = await getDb();
      const user = await t.createUser(`sim-${++n}@example.test`);
      const clock = { t: T0 };
      return {
        clock,
        store: () => createSupabaseSimStore(pgClient(t, user, clock)),
      };
    },
  ],
];

async function code(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as StoreError).code;
  }
  return "none";
}

const startInput = (mode: "practice" | "readiness" = "practice") => ({
  mode,
  profileId: "p1",
  profileVersion: 1,
  bankVersion: 3,
  algorithm: "alg-1",
});
const open = (
  s: SimStore,
  id: string,
  position: number,
  sectionId: string,
  minutes = 10,
) =>
  s.openSection({
    sessionId: id,
    position,
    sectionId,
    sectionType: "quant",
    level: 2,
    minutes,
  });
const answer = (
  s: SimStore,
  id: string,
  position: number,
  q: string,
  choice: number | null = 1,
) =>
  s.saveAnswer({
    sessionId: id,
    position,
    questionId: q,
    choice,
    outcome: choice === null ? null : "correct",
    flagged: false,
  });

describe.each(kinds)("SimStore contract: %s", (_name, setup) => {
  it("runs start, open, answer, close and finish", async () => {
    const env = await setup();
    const s = env.store();
    expect(await s.getActive()).toBeNull();
    const { id, startedAt } = await s.start(startInput());
    expect(startedAt).toEqual(T0);
    for (let p = 1; p <= 6; p++) {
      env.clock.t = at((p - 1) * 12 * MIN);
      const r = await open(s, id, p, `sec-${p}`);
      expect(r.openedAt).toEqual(env.clock.t);
      expect(r.deadlineAt).toEqual(new Date(env.clock.t.getTime() + 10 * MIN));
      env.clock.t = at((p - 1) * 12 * MIN + 5 * MIN);
      const a = await answer(s, id, p, `q-${p}-a`, p % 4);
      expect(a.savedAt).toEqual(env.clock.t);
      await answer(s, id, p, `q-${p}-b`, null);
      expect(await s.closeSection(id, p)).toBe("answered");
    }
    const active = await s.getActive();
    expect(active?.id).toBe(id);
    expect(active?.sections.map((x) => x.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(active?.answers).toHaveLength(12);
    expect(active?.answers[0]).toMatchObject({
      position: 1,
      questionId: "q-1-a",
      choice: 1,
      outcome: "correct",
      flagged: false,
    });
    expect(active?.answers[1]).toMatchObject({
      questionId: "q-1-b",
      choice: null,
      outcome: null,
    });
    expect(active).toMatchObject({
      mode: "practice",
      profileId: "p1",
      profileVersion: 1,
      bankVersion: 3,
      algorithm: "alg-1",
      status: "active",
      disqualified: [],
    });

    env.clock.t = at(80 * MIN);
    await s.finish(id, false);
    expect(await s.getActive()).toBeNull();
    const list = await s.listSessions();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id,
      status: "finished",
      finishedAt: at(80 * MIN),
      pausedAt: null,
    });
    expect(await code(s.finish(id, false))).toBe("not_active");
    expect(await s.exposedSectionIds()).toEqual(
      new Set(["sec-1", "sec-2", "sec-3", "sec-4", "sec-5", "sec-6"]),
    );
  });

  it("refuses an answer at the deadline", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput());
    await open(s, id, 1, "sec-1");
    env.clock.t = at(10 * MIN - 1);
    await answer(s, id, 1, "q1", 2);
    env.clock.t = at(10 * MIN);
    expect(await code(answer(s, id, 1, "q1", 3))).toBe("section_closed");
    expect(await s.closeSection(id, 1)).toBe("expired");
    expect(await s.closeSection(id, 1)).toBe("expired");
    const active = await s.getActive();
    expect(active?.answers[0]?.choice).toBe(2);
    expect(active?.sections[0]).toMatchObject({
      closeReason: "expired",
      closedAt: at(10 * MIN),
    });
  });

  it("refuses sections opened out of order", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput());
    expect(await code(open(s, id, 2, "sec-2"))).toBe("out_of_order");
    await open(s, id, 1, "sec-1");
    env.clock.t = at(5 * MIN);
    expect(await code(open(s, id, 2, "sec-2"))).toBe("out_of_order");
    expect(await code(open(s, id, 1, "sec-x"))).toBe("out_of_order");
    env.clock.t = at(10 * MIN);
    await open(s, id, 2, "sec-2");
    expect((await s.getActive())?.sections[0]).toMatchObject({
      closeReason: "expired",
      closedAt: at(10 * MIN),
    });
    expect(await code(s.finish(id, false))).toBe("out_of_order");
  });

  it("never offers an exposed section again, and leaves no trace", async () => {
    const env = await setup();
    const s = env.store();
    const first = await s.start(startInput());
    await open(s, first.id, 1, "sec-1");
    await s.finish(first.id, true);
    env.clock.t = at(MIN);
    const second = await s.start(startInput());
    expect(await code(open(s, second.id, 1, "sec-1"))).toBe("exposed");
    await open(s, second.id, 1, "sec-2");
    env.clock.t = at(30 * MIN);
    expect(await code(open(s, second.id, 2, "sec-1"))).toBe("exposed");
    const active = await s.getActive();
    expect(active?.sections).toHaveLength(1);
    expect(active?.sections[0]?.closedAt).toBeNull();
    expect(await s.exposedSectionIds()).toEqual(new Set(["sec-1", "sec-2"]));
    const list = await s.listSessions();
    expect(list.map((x) => x.id)).toEqual([second.id, first.id]);
    expect(list[1]?.status).toBe("abandoned");
  });

  it("allows one active session", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput());
    expect(await code(s.start(startInput("readiness")))).toBe("active_exists");
    await s.finish(id, true);
    await s.start(startInput("readiness"));
  });

  it("keeps remaining time through pause and resume", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput());
    await open(s, id, 1, "sec-1");
    env.clock.t = at(4 * MIN);
    await s.pause(id);
    await s.pause(id);
    let a = await s.getActive();
    expect(a?.pausedAt).toEqual(at(4 * MIN));
    expect(a?.pausedRemainingMs).toBe(6 * MIN);
    expect(a?.disqualified).toEqual([]);
    env.clock.t = at(30 * MIN);
    expect(await code(answer(s, id, 1, "q1"))).toBe("section_closed");
    expect(await code(s.closeSection(id, 1))).toBe("not_active");
    expect(await code(open(s, id, 2, "sec-2"))).toBe("not_active");
    expect(await code(s.finish(id, false))).toBe("out_of_order");
    await s.resume(id);
    await s.resume(id);
    a = await s.getActive();
    expect(a?.pausedAt).toBeNull();
    expect(a?.pausedRemainingMs).toBeNull();
    expect(a?.sections[0]?.deadlineAt).toEqual(at(36 * MIN));
    env.clock.t = at(36 * MIN - 1);
    await answer(s, id, 1, "q1");
    env.clock.t = at(36 * MIN);
    expect(await code(answer(s, id, 1, "q1"))).toBe("section_closed");
  });

  it("disqualifies a readiness session that pauses", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput("readiness"));
    await open(s, id, 1, "sec-1");
    await s.pause(id);
    await s.resume(id);
    await s.pause(id);
    expect((await s.getActive())?.disqualified).toEqual(["pause"]);
    await s.disqualify(id, "device");
    await s.disqualify(id, "device");
    await s.disqualify(id, "pause");
    expect((await s.getActive())?.disqualified).toEqual(["pause", "device"]);
    expect(await code(s.disqualify(id, "other"))).toBe("invalid_input");
  });

  it("returns the same deadline after a fresh store instance (refresh)", async () => {
    const env = await setup();
    const { id } = await env.store().start(startInput());
    const opened = await open(env.store(), id, 1, "sec-1");
    await answer(env.store(), id, 1, "q1", 0);
    env.clock.t = at(3 * MIN);
    const a = await env.store().getActive();
    expect(a?.id).toBe(id);
    expect(a?.sections[0]?.deadlineAt).toEqual(opened.deadlineAt);
    expect(a?.sections[0]?.openedAt).toEqual(opened.openedAt);
    expect(a?.answers).toHaveLength(1);
  });

  it("closes the last section as expired when finishing after its deadline", async () => {
    const env = await setup();
    const s = env.store();
    const { id } = await s.start(startInput());
    for (let p = 1; p <= 6; p++) {
      env.clock.t = at((p - 1) * 11 * MIN);
      await open(s, id, p, `sec-${p}`);
      if (p < 6) await s.closeSection(id, p);
    }
    env.clock.t = at(5 * 11 * MIN + 9 * MIN);
    expect(await code(s.finish(id, false))).toBe("out_of_order");
    env.clock.t = at(5 * 11 * MIN + 10 * MIN);
    await s.finish(id, false);
    const [done] = await s.listSessions();
    expect(done?.status).toBe("finished");
    expect(done?.sections[5]?.closeReason).toBe("expired");
  });

  it("rejects bad input and unknown ids", async () => {
    const env = await setup();
    const s = env.store();
    expect(await code(s.start({ ...startInput(), algorithm: "" }))).toBe(
      "invalid_input",
    );
    expect(
      await code(
        s.openSection({
          sessionId: UNKNOWN,
          position: 1,
          sectionId: "a",
          sectionType: "q",
          level: 1,
          minutes: 5,
        }),
      ),
    ).toBe("not_found");
    expect(await code(s.closeSection(UNKNOWN, 1))).toBe("not_found");
    expect(await code(s.pause(UNKNOWN))).toBe("not_found");
    expect(await code(s.finish(UNKNOWN, true))).toBe("not_found");
    const { id } = await s.start(startInput());
    expect(await code(open(s, id, 7, "a"))).toBe("invalid_input");
    expect(await code(open(s, id, 1, "a", 61))).toBe("invalid_input");
    expect(
      await code(
        s.openSection({
          sessionId: id,
          position: 1,
          sectionId: "a",
          sectionType: "q",
          level: 4,
          minutes: 5,
        }),
      ),
    ).toBe("invalid_input");
    expect(await code(answer(s, id, 1, "q1"))).toBe("not_found");
    await open(s, id, 1, "sec-1");
    expect(await code(answer(s, id, 1, "q1", 4))).toBe("invalid_input");
    expect(
      await code(
        s.saveAnswer({
          sessionId: id,
          position: 1,
          questionId: "q1",
          choice: 1,
          outcome: null,
          flagged: false,
        }),
      ),
    ).toBe("invalid_input");
    expect(await code(s.closeSection(id, 2))).toBe("not_found");
    await answer(s, id, 1, "q1");
    expect(await code(answer(s, id, 2, "q1"))).toBe("not_found");
    await s.finish(id, true);
    expect(await code(open(s, id, 2, "sec-2"))).toBe("not_active");
    expect(await code(answer(s, id, 1, "q1"))).toBe("not_active");
    expect(await code(s.pause(id))).toBe("not_active");
    expect(await code(s.resume(id))).toBe("not_active");
    expect(await code(s.disqualify(id, "aid"))).toBe("not_active");
  });
});

describe("memory sim store specifics", () => {
  it("serverNow returns the clock", async () => {
    const s = createMemorySimStore({ now: () => T0 });
    expect(await s.serverNow()).toEqual(T0);
  });
});

describe("mapError for simulation codes", () => {
  it.each([
    "active_exists",
    "out_of_order",
    "exposed",
    "section_closed",
    "not_active",
  ])("maps %s", (m) => {
    const e = mapError({ code: "P0001", message: m });
    expect(e).toBeInstanceOf(StoreError);
    expect(e.code).toBe(m);
  });
});
