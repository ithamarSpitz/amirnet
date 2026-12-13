// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;
let n = 0;

const T0 = "2027-01-01T10:00:00Z";
const at = (min: number, sec = 0) =>
  new Date(Date.parse(T0) + min * 60_000 + sec * 1000).toISOString();

async function setNow(iso: string) {
  await t.asAdmin(
    `create or replace function public.sim_now() returns timestamptz
     language sql stable as $$ select '${iso}'::timestamptz $$`,
  );
}
async function resetNow() {
  await t.asAdmin(
    "create or replace function public.sim_now() returns timestamptz language sql stable as $$ select now() $$",
  );
}

async function start(user: string, mode = "practice") {
  const rows = await t.asUser<{ session_id: string }>(
    user,
    "select * from public.start_simulation($1, 'p1', 1, 1, 'alg')",
    [mode],
  );
  return rows[0]!.session_id;
}
const open = (
  user: string,
  sid: string,
  pos: number,
  sec: string,
  minutes = 10,
) =>
  t.asUser<{ opened_at: Date; deadline_at: Date }>(
    user,
    "select * from public.open_section($1,$2,$3,'sc',2,$4)",
    [sid, pos, sec, minutes],
  );
const answer = (
  user: string,
  sid: string,
  pos: number,
  q: string,
  choice: number | null = 1,
) =>
  t.asUser(user, "select public.save_sim_answer($1,$2,$3,$4,$5,false) as s", [
    sid,
    pos,
    q,
    choice,
    choice === null ? null : "correct",
  ]);
const close = (user: string, sid: string, pos: number) =>
  t.asUser<{ r: string }>(user, "select public.close_section($1,$2) as r", [
    sid,
    pos,
  ]);
const pause = (user: string, sid: string) =>
  t.asUser(user, "select public.pause_simulation($1)", [sid]);
const resume = (user: string, sid: string) =>
  t.asUser(user, "select public.resume_simulation($1)", [sid]);
const finish = (user: string, sid: string, abandon = false) =>
  t.asUser(user, "select public.finish_simulation($1,$2)", [sid, abandon]);
const session = async (user: string, sid: string) =>
  (
    await t.asUser<{
      status: string;
      disqualified: string[];
      paused_at: Date | null;
      paused_remaining_ms: number | null;
    }>(user, "select * from public.simulation_sessions where id = $1", [sid])
  )[0]!;
const deadline = async (user: string, sid: string, pos: number) =>
  (
    await t.asUser<{ d: Date }>(
      user,
      "select deadline_at as d from public.simulation_sections where session_id=$1 and position=$2",
      [sid, pos],
    )
  )[0]!.d;
const sec = () => `sim-sec-${++n}`;

beforeAll(async () => {
  // Avoid competing with the harness suite's fixed five-second PGlite tests.
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  const { createTestDb } = await import("./testing/harness.ts");
  t = await createTestDb();
  a = await t.createUser("a@example.com");
  b = await t.createUser("b@example.com");
}, 60_000);
afterAll(async () => {
  await t?.close();
});

describe("access control", () => {
  it("keeps other learners out with not_found", async () => {
    const sid = await start(a);
    await open(a, sid, 1, sec());
    for (const run of [
      () => open(b, sid, 1, sec()),
      () => answer(b, sid, 1, "q"),
      () => close(b, sid, 1),
      () => pause(b, sid),
      () => resume(b, sid),
      () => finish(b, sid),
      () => t.asUser(b, "select public.disqualify_simulation($1,'aid')", [sid]),
    ]) {
      await expect(run()).rejects.toThrow("not_found");
    }
    await finish(a, sid, true);
  });

  it("refuses anon and callers without a user id", async () => {
    const calls = [
      "select * from public.start_simulation('practice','p',1,1,'a')",
      "select * from public.open_section(gen_random_uuid(),1,'x','sc',1,1)",
      "select public.save_sim_answer(gen_random_uuid(),1,'q',null,null,false)",
      "select public.close_section(gen_random_uuid(),1)",
      "select public.pause_simulation(gen_random_uuid())",
      "select public.resume_simulation(gen_random_uuid())",
      "select public.disqualify_simulation(gen_random_uuid(),'aid')",
      "select public.finish_simulation(gen_random_uuid(),true)",
      "select public.sim_now()",
    ];
    for (const sql of calls) {
      await expect(t.asAnon(sql)).rejects.toThrow(/permission denied/);
    }
    await expect(
      t.asAdmin(
        "select * from public.start_simulation('practice','p',1,1,'a')",
      ),
    ).rejects.toThrow("not_authenticated");
  });

  it("gives authenticated no direct writes", async () => {
    const sid = await start(a);
    for (const sql of [
      "insert into public.simulation_sessions (user_id, mode, profile_id, profile_version, bank_version, algorithm, started_at, status) values (gen_random_uuid(),'practice','p',1,1,'a',now(),'active')",
      "update public.simulation_sessions set status = 'finished'",
      "delete from public.simulation_sessions",
      "insert into public.simulation_sections (session_id,user_id,position,section_id,section_type,level,minutes,opened_at,deadline_at) values (gen_random_uuid(),gen_random_uuid(),1,'x','sc',1,1,now(),now())",
      "update public.simulation_sections set minutes = 1",
      "delete from public.simulation_sections",
      "insert into public.simulation_answers (session_id,user_id,position,question_id,saved_at) values (gen_random_uuid(),gen_random_uuid(),1,'q',now())",
      "update public.simulation_answers set flagged = true",
      "delete from public.simulation_answers",
      "insert into public.simulation_exposures (user_id,section_id,session_id,exposed_at) values (gen_random_uuid(),'x',gen_random_uuid(),now())",
      "update public.simulation_exposures set section_id = 'y'",
      "delete from public.simulation_exposures",
    ]) {
      await expect(t.asUser(a, sql), sql).rejects.toThrow(/permission denied/);
    }
    await finish(a, sid, true);
  });
});

describe("deadline", () => {
  it("accepts an answer a second before and refuses at the deadline", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec(), 10);
    await setNow(at(9, 59));
    await answer(a, sid, 1, "d-q1");
    await setNow(at(10));
    await expect(answer(a, sid, 1, "d-q2")).rejects.toThrow("section_closed");
    expect((await close(a, sid, 1))[0]!.r).toBe("expired");
    expect((await close(a, sid, 1))[0]!.r).toBe("expired");
    await resetNow();
    await finish(a, sid, true);
  });

  it("closes as answered before the deadline, idempotently", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec(), 10);
    await setNow(at(3));
    expect((await close(a, sid, 1))[0]!.r).toBe("answered");
    await setNow(at(30));
    expect((await close(a, sid, 1))[0]!.r).toBe("answered");
    await expect(answer(a, sid, 1, "c-q1")).rejects.toThrow("section_closed");
    await resetNow();
    await finish(a, sid, true);
  });

  it("saves flags, upserts, and rejects a question under another position", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec());
    await answer(a, sid, 1, "u-q1", null);
    await answer(a, sid, 1, "u-q1", 2);
    const rows = await t.asUser<{ choice: number; outcome: string }>(
      a,
      "select * from public.simulation_answers where session_id=$1",
      [sid],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.choice).toBe(2);
    await t.asUser(a, "select public.save_sim_answer($1,1,'u-q1',2,'correct',true)", [sid]);
    const flagged = await t.asUser<{ flagged: boolean }>(
      a,
      "select flagged from public.simulation_answers where session_id=$1 and question_id='u-q1'",
      [sid],
    );
    expect(flagged[0]!.flagged).toBe(true);
    await t.asUser(a, "select public.save_sim_answer($1,1,'u-q1',null,null,false)", [sid]);
    const kept = await t.asUser<{ choice: number; flagged: boolean }>(
      a,
      "select choice, flagged from public.simulation_answers where session_id=$1 and question_id='u-q1'",
      [sid],
    );
    expect(kept[0]).toMatchObject({ choice: 2, flagged: false });
    await close(a, sid, 1);
    await open(a, sid, 2, sec());
    await expect(answer(a, sid, 2, "u-q1")).rejects.toThrow("invalid_input");
    await expect(
      t.asUser(a, "select public.save_sim_answer($1,2,'u-q2',1,null,false)", [
        sid,
      ]),
    ).rejects.toThrow("invalid_input");
    await resetNow();
    await finish(a, sid, true);
  });
});

describe("order and exposure", () => {
  it("enforces one active, order, and exposure", async () => {
    const s1 = await start(a);
    await expect(start(a)).rejects.toThrow("active_exists");
    await expect(open(a, s1, 2, sec())).rejects.toThrow("out_of_order");
    const used = sec();
    await open(a, s1, 1, used);
    await expect(open(a, s1, 2, sec())).rejects.toThrow("out_of_order");
    await expect(open(a, s1, 1, sec())).rejects.toThrow("out_of_order");
    await finish(a, s1, true);
    const s2 = await start(a);
    await expect(open(a, s2, 1, used)).rejects.toThrow("exposed");
    await finish(a, s2, true);
    expect((await session(a, s2)).status).toBe("abandoned");
  });

  it("closes a previous expired section when opening the next", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec(), 5);
    await setNow(at(6));
    await open(a, sid, 2, sec());
    const r = await t.asUser<{ close_reason: string }>(
      a,
      "select close_reason from public.simulation_sections where session_id=$1 and position=1",
      [sid],
    );
    expect(r[0]!.close_reason).toBe("expired");
    await resetNow();
    await finish(a, sid, true);
  });

  it("checks input after state", async () => {
    const sid = await start(a);
    await expect(
      t.asUser(a, "select * from public.open_section($1,7,'x','sc',2,10)", [
        sid,
      ]),
    ).rejects.toThrow("invalid_input");
    await expect(
      t.asUser(a, "select * from public.start_simulation('bogus','p',1,1,'a')"),
    ).rejects.toThrow("active_exists");
    await finish(a, sid, true);
    await expect(
      t.asUser(a, "select * from public.start_simulation('bogus','p',1,1,'a')"),
    ).rejects.toThrow("invalid_input");
    await expect(open(a, sid, 1, sec())).rejects.toThrow("not_active");
  });
});

describe("pause", () => {
  it("keeps the remaining time across a pause", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec(), 20);
    await setNow(at(5));
    await pause(a, sid);
    const paused = await session(a, sid);
    expect(paused.paused_remaining_ms).toBe(15 * 60_000);
    await expect(answer(a, sid, 1, "p-q1")).rejects.toThrow("section_closed");
    await expect(close(a, sid, 1)).rejects.toThrow("not_active");
    await expect(open(a, sid, 2, sec())).rejects.toThrow("not_active");
    await pause(a, sid);
    await setNow(at(15));
    await resume(a, sid);
    await resume(a, sid);
    expect((await deadline(a, sid, 1)).toISOString()).toBe(at(30));
    await answer(a, sid, 1, "p-q1");
    expect((await session(a, sid)).paused_at).toBeNull();
    await resetNow();
    await finish(a, sid, true);
  });

  it("disqualifies readiness on pause but not practice", async () => {
    const r = await start(a, "readiness");
    await open(a, r, 1, sec());
    await pause(a, r);
    await pause(a, r);
    expect((await session(a, r)).disqualified).toEqual(["pause"]);
    await finish(a, r, true);
    const p = await start(a, "practice");
    await open(a, p, 1, sec());
    await pause(a, p);
    expect((await session(a, p)).disqualified).toEqual([]);
    await finish(a, p, true);
  });

  it("records each disqualification once and only while active", async () => {
    const sid = await start(a, "readiness");
    const dq = (r: string) =>
      t.asUser(a, "select public.disqualify_simulation($1,$2)", [sid, r]);
    await dq("aid");
    await dq("aid");
    await dq("network_loss");
    expect((await session(a, sid)).disqualified).toEqual([
      "aid",
      "network_loss",
    ]);
    await expect(dq("nope")).rejects.toThrow("invalid_input");
    await finish(a, sid, true);
    await expect(dq("device")).rejects.toThrow("not_active");
    await expect(pause(a, sid)).rejects.toThrow("not_active");
    await expect(answer(a, sid, 1, "x")).rejects.toThrow("not_active");
  });
});

describe("finish", () => {
  it("needs six closed positions unless abandoning", async () => {
    const sid = await start(a);
    await setNow(T0);
    for (let p = 1; p <= 5; p++) {
      await open(a, sid, p, sec(), 10);
      await close(a, sid, p);
    }
    await expect(finish(a, sid)).rejects.toThrow("out_of_order");
    await open(a, sid, 6, sec(), 10);
    await expect(finish(a, sid)).rejects.toThrow("out_of_order");
    await setNow(at(11));
    await finish(a, sid);
    expect((await session(a, sid)).status).toBe("finished");
    const r = await t.asUser<{ close_reason: string }>(
      a,
      "select close_reason from public.simulation_sections where session_id=$1 and position=6",
      [sid],
    );
    expect(r[0]!.close_reason).toBe("expired");
    await resetNow();
    const s2 = await start(a);
    await finish(a, s2, true);
  });

  it("finishes when position 6 ran out before a pause", async () => {
    const sid = await start(a);
    await setNow(T0);
    for (let p = 1; p <= 5; p++) {
      await open(a, sid, p, sec(), 10);
      await close(a, sid, p);
    }
    await open(a, sid, 6, sec(), 10);
    await setNow(at(11));
    await pause(a, sid);
    await setNow(at(30));
    await finish(a, sid);
    expect((await session(a, sid)).status).toBe("finished");
    await resetNow();
  });

  it("refuses a paused open as not_active before checking its input", async () => {
    const sid = await start(a);
    await setNow(T0);
    await open(a, sid, 1, sec(), 10);
    await pause(a, sid);
    await expect(
      t.asUser(a, "select * from public.open_section($1, 99, '', 'sc', 9, 0)", [sid]),
    ).rejects.toThrow("not_active");
    await resetNow();
    await finish(a, sid, true);
    expect((await session(a, sid)).status).toBe("abandoned");
  });
});
