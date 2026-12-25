// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/harness.ts";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(async () => {
  await t.close();
});

// Timestamps come from clock_timestamp(); a short pause keeps "newer than" unambiguous.
const tick = () => new Promise((r) => setTimeout(r, 20));
let n = 0;
const email = () => `fix${++n}@example.com`;
const newId = () => crypto.randomUUID();

async function submit(uid: string, body = "something is broken", shot: string | null = null) {
  const rows = await t.asUser<{ id: string }>(
    uid,
    "select public.submit_fix_report('bug', $1, $2) as id",
    [body, shot],
  );
  return rows[0]!.id;
}
const comment = (uid: string, id: string, body: string, img: string | null = null) =>
  t.asUser(uid, "select public.add_fix_comment($1, $2, $3)", [id, body, img]);
const team = (id: string, kind: string, body: string, img: string | null, status: string | null) =>
  t.asAdmin("select public.team_post_fix_message($1, $2, $3, $4, $5)", [id, kind, body, img, status]);
const statusOf = async (id: string) =>
  (await t.asAdmin<{ status: string }>("select status from public.fix_reports where id = $1", [id]))[0]!
    .status;
const unread = async (uid: string) =>
  (await t.asUser<{ c: number }>(uid, "select public.fix_unread_count() as c"))[0]!.c;

describe("chat order and status", () => {
  it("keeps several messages each way, with images, in order; comments keep the status", async () => {
    const a = await t.createUser(email());
    const id = await submit(a, "first", `${a}/${newId()}/shot.png`);
    await comment(a, id, "c1");
    await team(id, "reply", "r1", null, "explained");
    await comment(a, id, "c2", `${a}/${id}/${newId()}.png`);
    await team(id, "proposal", "p1", `${a}/${id}/mock.png`, "proposed");
    await comment(a, id, "c3");
    expect(await statusOf(id)).toBe("proposed");
    await team(id, "reply", "r2", `${a}/${id}/more.webp`, null);
    expect(await statusOf(id)).toBe("proposed");
    const rows = await t.asUser<{ body: string; author: string; image_path: string | null }>(
      a,
      "select body, author, image_path from public.fix_messages where report_id = $1 order by created_at, seq",
      [id],
    );
    expect(rows.map((r) => r.body)).toEqual(["c1", "r1", "c2", "p1", "c3", "r2"]);
    expect(rows.map((r) => r.author)).toEqual(["learner", "team", "learner", "team", "learner", "team"]);
    expect(rows.filter((r) => r.image_path !== null)).toHaveLength(3);
  });

  it("team may set any status", async () => {
    const a = await t.createUser(email());
    const id = await submit(a);
    for (const s of ["in_progress", "done", "new", "approved"]) {
      await team(id, "status", "", null, s);
      expect(await statusOf(id)).toBe(s);
    }
    await expect(team(id, "status", "", null, "bogus")).rejects.toThrow();
  });

  it("validates input", async () => {
    const a = await t.createUser(email());
    const b = await t.createUser(email());
    await expect(submit(a, "   ")).rejects.toThrow(/invalid_input/);
    await expect(submit(a, "x".repeat(4001))).rejects.toThrow(/invalid_input/);
    await expect(submit(a, "x".repeat(4000))).resolves.toBeTruthy();
    await expect(submit(a, "ok", `${b}/x/y.png`)).rejects.toThrow(/invalid_input/);
    await expect(
      t.asUser(a, "select public.submit_fix_report('other', 'x', null)"),
    ).rejects.toThrow(/invalid_input/);
    const id = await submit(a);
    await expect(comment(a, id, "x", `${b}/x/y.png`)).rejects.toThrow(/invalid_input/);
    await expect(comment(a, id, "")).rejects.toThrow(/invalid_input/);
    await expect(comment(a, id, "", `${a}/${id}/y.png`)).resolves.toBeTruthy();
    await expect(comment(b, id, "hi")).rejects.toThrow(/not_found/);
    await expect(team(id, "comment", "x", null, null)).rejects.toThrow(/invalid_input/);
    await expect(team(id, "reply", "x", `${b}/x.png`, null)).rejects.toThrow(/invalid_input/);
  });
});

describe("isolation", () => {
  it("user B cannot see A's reports, messages or objects; anon sees nothing", async () => {
    const a = await t.createUser(email());
    const b = await t.createUser(email());
    const id = await submit(a);
    await comment(a, id, "hello");
    await t.asAdmin(
      "insert into storage.objects (bucket_id, name, owner) values ('fix-reports', $1, $2)",
      [`${a}/${id}/x.png`, a],
    );
    const q = (sql: string) => t.asUser<{ id: string }>(b, sql);
    expect(await q("select id from public.fix_reports where id = '" + id + "'")).toEqual([]);
    expect(await q("select id from public.fix_messages")).toEqual([]);
    expect(await q("select id from storage.objects")).toEqual([]);
    expect((await t.asUser(a, "select id from storage.objects")).length).toBeGreaterThan(0);
    await expect(t.asAnon("select id from public.fix_reports")).rejects.toThrow();
    await expect(t.asAnon("select id from public.fix_messages")).rejects.toThrow();
    expect(await t.asAnon("select id from storage.objects")).toEqual([]);
    await expect(t.asAnon("select public.fix_unread_count()")).rejects.toThrow();
    await expect(t.asAnon("select public.submit_fix_report('bug','x',null)")).rejects.toThrow();
    await expect(t.asUser(b, "select public.mark_fix_seen($1)", [id])).rejects.toThrow(/not_found/);
  });

  it("learners cannot write tables directly or call the team function", async () => {
    const a = await t.createUser(email());
    const id = await submit(a);
    await expect(
      t.asUser(a, "insert into public.fix_reports (owner, kind, body) values ($1, 'bug', 'x')", [a]),
    ).rejects.toThrow();
    await expect(
      t.asUser(a, "insert into public.fix_messages (report_id, author, kind) values ($1, 'team', 'reply')", [id]),
    ).rejects.toThrow();
    await expect(t.asUser(a, "update public.fix_reports set status = 'done'")).rejects.toThrow();
    await expect(t.asUser(a, "delete from public.fix_reports")).rejects.toThrow();
    await expect(
      t.asUser(a, "select public.team_post_fix_message($1, 'reply', 'x', null, 'done')", [id]),
    ).rejects.toThrow();
    await expect(
      t.asAnon("select public.team_post_fix_message($1, 'reply', 'x', null, 'done')", [id]),
    ).rejects.toThrow();
    expect(await statusOf(id)).toBe("new");
  });
});

describe("approval", () => {
  it("works only from proposed and only for the owner", async () => {
    const a = await t.createUser(email());
    const b = await t.createUser(email());
    const id = await submit(a);
    const approve = (uid: string) => t.asUser(uid, "select public.approve_fix_proposal($1)", [id]);
    await expect(approve(a)).rejects.toThrow(/not_proposed/);
    await team(id, "reply", "why", null, "explained");
    await expect(approve(a)).rejects.toThrow(/not_proposed/);
    await team(id, "proposal", "mock", `${a}/${id}/m.png`, "proposed");
    await expect(approve(b)).rejects.toThrow(/not_found/);
    expect(await statusOf(id)).toBe("proposed");
    await approve(a);
    expect(await statusOf(id)).toBe("approved");
    const kinds = await t.asAdmin<{ kind: string }>(
      "select kind from public.fix_messages where report_id = $1 and author = 'learner'",
      [id],
    );
    expect(kinds.map((k) => k.kind)).toEqual(["approval"]);
    await expect(approve(a)).rejects.toThrow(/not_proposed/);
  });
});

describe("unread count", () => {
  it("changes after a team message and after mark_fix_seen", async () => {
    const a = await t.createUser(email());
    const b = await t.createUser(email());
    expect(await unread(a)).toBe(0);
    const id = await submit(a);
    await tick();
    expect(await unread(a)).toBe(0);
    await comment(a, id, "mine");
    await tick();
    expect(await unread(a)).toBe(0);
    await team(id, "reply", "hi", null, "explained");
    await tick();
    expect(await unread(a)).toBe(1);
    expect(await unread(b)).toBe(0);
    await t.asUser(a, "select public.mark_fix_seen($1)", [id]);
    await tick();
    expect(await unread(a)).toBe(0);
    await team(id, "reply", "again", null, null);
    expect(await unread(a)).toBe(1);
    const id2 = await submit(a);
    await tick();
    await team(id2, "reply", "other", null, null);
    expect(await unread(a)).toBe(2);
  });
});

describe("storage", () => {
  it("lets a learner insert under their own uid prefix only, and select only their own", async () => {
    const a = await t.createUser(email());
    const b = await t.createUser(email());
    const ins = (uid: string, name: string, bucket = "fix-reports") =>
      t.asUser(uid, "insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)", [
        bucket,
        name,
        uid,
      ]);
    await ins(a, `${a}/${newId()}/a.png`);
    await ins(b, `${b}/${newId()}/b.png`);
    await expect(ins(a, `${b}/${newId()}/evil.png`)).rejects.toThrow();
    await expect(ins(a, `x.png`)).rejects.toThrow();
    await t.asAdmin("insert into storage.buckets (id, name) values ('other', 'other')");
    await expect(ins(a, `${a}/x/a.png`, "other")).rejects.toThrow();
    // A team image stored under A's prefix (service role) is readable by A, not by B.
    await t.asAdmin("insert into storage.objects (bucket_id, name) values ('fix-reports', $1)", [
      `${a}/team/mock.png`,
    ]);
    const names = async (uid: string) =>
      (await t.asUser<{ name: string }>(uid, "select name from storage.objects order by name")).map(
        (r) => r.name,
      );
    expect((await names(a)).every((x) => x.startsWith(`${a}/`))).toBe(true);
    expect(await names(a)).toContain(`${a}/team/mock.png`);
    expect((await names(b)).every((x) => x.startsWith(`${b}/`))).toBe(true);
    await expect(
      t.asUser(a, "update storage.objects set name = 'z' where true returning 1"),
    ).resolves.toEqual([]);
    await expect(t.asAnon("insert into storage.objects (bucket_id, name) values ('fix-reports', 'q')")).rejects.toThrow();
  });

  it("creates a private, limited bucket", async () => {
    const rows = await t.asAdmin<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      "select public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'fix-reports'",
    );
    expect(rows).toEqual([
      {
        public: false,
        file_size_limit: "5242880",
        allowed_mime_types: ["image/png", "image/jpeg", "image/webp"],
      },
    ]);
  });
});
