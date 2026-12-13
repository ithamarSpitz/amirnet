// @vitest-environment node
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestDb } from "./testing/harness.ts";

let t: TestDb;
let a: string;
let b: string;

interface Started {
  draft_id: string;
  created_at: Date;
  expires_at: Date;
  key_b64: string;
}

const b64 = (n: number) => randomBytes(n).toString("base64");
const IV = () => b64(12);
const CT = (n = 32) => b64(n);

async function start(user: string, slot: string) {
  const rows = await t.asUser<Started>(
    user,
    "select * from public.start_draft($1)",
    [slot],
  );
  return rows[0]!;
}
const save = (user: string, id: string, v: number, iv = IV(), ct = CT()) =>
  t.asUser(user, "select public.save_draft_version($1,$2,$3,$4) as saved_at", [
    id,
    v,
    iv,
    ct,
  ]);
const getKey = (user: string, id: string) =>
  t.asUser<{ k: string }>(user, "select public.get_draft_key($1) as k", [id]);
const getDraft = (user: string, id: string) =>
  t.asUser<{
    version: number;
    iv_b64: string;
    ciphertext_b64: string;
    saved_at: Date;
    expires_at: Date;
  }>(user, "select * from public.get_draft($1)", [id]);
const list = (user: string) =>
  t.asUser<{ draft_id: string; latest_version: number | null }>(
    user,
    "select * from public.list_drafts()",
  );

async function setNow(iso: string) {
  await t.asAdmin(
    `create or replace function public.draft_now() returns timestamptz
     language sql stable as $$ select '${iso}'::timestamptz $$`,
  );
}
async function resetNow() {
  await t.asAdmin(
    "create or replace function public.draft_now() returns timestamptz language sql stable as $$ select now() $$",
  );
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

describe("access control", () => {
  it("keeps other users and anon out", async () => {
    const d = await start(a, "ac-slot");
    await save(a, d.draft_id, 1);
    for (const run of [
      () => getKey(b, d.draft_id),
      () => save(b, d.draft_id, 2),
      () => getDraft(b, d.draft_id),
    ]) {
      await expect(run()).rejects.toThrow("not_found");
    }
    expect(await list(b)).toEqual([]);
    expect((await list(a)).map((r) => r.draft_id)).toContain(d.draft_id);
    await expect(
      t.asAnon("select public.get_draft_key($1)", [d.draft_id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select public.save_draft_version($1,1,$2,$3)", [
        d.draft_id,
        IV(),
        CT(),
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select * from public.get_draft($1)", [d.draft_id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select * from public.list_drafts()"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select * from public.start_draft('x')"),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses a caller without a user id", async () => {
    await expect(
      t.asAdmin("select * from public.start_draft('x')"),
    ).rejects.toThrow("not_authenticated");
  });

  it("gives authenticated no select on any table", async () => {
    for (const table of ["drafts", "draft_keys", "draft_versions"]) {
      await expect(
        t.asUser(a, `select * from public.${table}`),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe("start_draft", () => {
  it("is idempotent per slot and keys differ between drafts", async () => {
    const one = await start(a, "idem");
    const two = await start(a, "idem");
    expect(two).toEqual(one);
    const other = await start(a, "idem-2");
    const third = await start(b, "idem");
    expect(Buffer.from(one.key_b64, "base64")).toHaveLength(32);
    expect(Buffer.from(other.key_b64, "base64")).toHaveLength(32);
    expect(other.key_b64).not.toBe(one.key_b64);
    expect(third.key_b64).not.toBe(one.key_b64);
    expect(third.draft_id).not.toBe(one.draft_id);
    expect((await getKey(a, one.draft_id))[0]!.k).toBe(one.key_b64);
    expect(one.expires_at.getTime() - one.created_at.getTime()).toBe(
      30 * 86_400_000,
    );
  });
});

describe("expiry", () => {
  it("denies everything from expires_at exactly and works one second earlier", async () => {
    const d = await start(a, "exp");
    await save(a, d.draft_id, 1);
    // Take expires_at from PostgreSQL as text: a JavaScript Date drops the microseconds.
    const [row] = await t.asAdmin<{ exp: string; before: string }>(
      `select expires_at::text as exp, (expires_at - interval '1 second')::text as before
         from public.drafts where id = '${d.draft_id}'`,
    );
    const exp = row!.exp;
    const before = row!.before;
    try {
      await setNow(before);
      await getKey(a, d.draft_id);
      await getDraft(a, d.draft_id);
      await save(a, d.draft_id, 2);
      expect((await start(a, "exp")).draft_id).toBe(d.draft_id);
      expect((await list(a)).map((r) => r.draft_id)).toContain(d.draft_id);

      await setNow(exp);
      await expect(getKey(a, d.draft_id)).rejects.toThrow("expired");
      await expect(save(a, d.draft_id, 3)).rejects.toThrow("expired");
      await expect(getDraft(a, d.draft_id)).rejects.toThrow("expired");
      await expect(start(a, "exp")).rejects.toThrow("expired");
      expect((await list(a)).map((r) => r.draft_id)).not.toContain(d.draft_id);
    } finally {
      await resetNow();
    }
  });
});

describe("versions", () => {
  it("accepts consecutive versions and returns the latest", async () => {
    const d = await start(a, "ver");
    expect(await getDraft(a, d.draft_id)).toEqual([]);
    await save(a, d.draft_id, 1);
    await save(a, d.draft_id, 2);
    expect((await getDraft(a, d.draft_id))[0]!.version).toBe(2);
    await expect(save(a, d.draft_id, 2)).rejects.toThrow("version_conflict");
    await expect(save(a, d.draft_id, 4)).rejects.toThrow("version_conflict");
    expect(
      (await list(a)).find((r) => r.draft_id === d.draft_id)!.latest_version,
    ).toBe(2);
  });

  it("returns exactly what was saved, as canonical base64", async () => {
    const d = await start(a, "roundtrip");
    const iv = randomBytes(12);
    const ct = randomBytes(1_000);
    const saved = await t.asUser<{ saved_at: Date }>(
      a,
      "select public.save_draft_version($1,1,$2,$3) as saved_at",
      [d.draft_id, iv.toString("base64"), ct.toString("base64")],
    );
    const row = (await getDraft(a, d.draft_id))[0]!;
    expect(row.ciphertext_b64).not.toContain("\n");
    expect(row.ciphertext_b64).toBe(ct.toString("base64"));
    expect(row.iv_b64).toBe(iv.toString("base64"));
    expect(row.saved_at).toEqual(saved[0]!.saved_at);
    expect(row.expires_at).toEqual(d.expires_at);
  });

  it("rejects bad input before any insert", async () => {
    const d = await start(a, "bad");
    await expect(save(a, d.draft_id, 1, b64(13))).rejects.toThrow(
      "invalid_input",
    );
    await expect(save(a, d.draft_id, 1, IV(), CT(65_537))).rejects.toThrow(
      "invalid_input",
    );
    await expect(save(a, d.draft_id, 1, IV(), CT(15))).rejects.toThrow(
      "invalid_input",
    );
    await expect(save(a, d.draft_id, 1, "***", CT())).rejects.toThrow(
      "invalid_input",
    );
    const big = randomBytes(65_536);
    await save(a, d.draft_id, 1, IV(), big.toString("base64"));
    const row = (await getDraft(a, d.draft_id))[0]!;
    expect(row.version).toBe(1);
    expect(Buffer.from(row.ciphertext_b64, "base64").equals(big)).toBe(true);
    expect(row.ciphertext_b64).not.toContain("\n");
  });
});

describe("purge_expired_drafts", () => {
  it("deletes only expired drafts' keys and versions and keeps their slots", async () => {
    const old = await start(a, "purge-old");
    await save(a, old.draft_id, 1);
    try {
      await setNow(new Date(Date.now() - 40 * 86_400_000).toISOString());
      const gone = await start(b, "purge-gone");
      await save(b, gone.draft_id, 1);
      await resetNow();
      const keep = await start(a, "purge-keep");
      await save(a, keep.draft_id, 1);

      await setNow(new Date(Date.now() + 31 * 86_400_000).toISOString());
      const keepLater = await start(b, "purge-keep-later");
      await resetNow();
      // Move time to when only the two older drafts are expired.
      await setNow(new Date(Date.now() + 29 * 86_400_000).toISOString());
      const count = await t.asAdmin<{ n: number }>(
        "select public.purge_expired_drafts() as n",
      );
      expect(count[0]!.n).toBe(1);
      const left = await t.asAdmin<{ id: string }>(
        "select id from public.drafts",
      );
      const ids = left.map((r) => r.id);
      // The row stays as a tombstone so the slot can never restart its 30 days.
      expect(ids).toContain(gone.draft_id);
      await expect(start(b, "purge-gone")).rejects.toThrow(/expired/);
      const again = await t.asAdmin<{ n: number }>("select public.purge_expired_drafts() as n");
      expect(again[0]!.n).toBe(0);
      expect(ids).toContain(old.draft_id);
      expect(ids).toContain(keep.draft_id);
      expect(ids).toContain(keepLater.draft_id);
      const orphans = await t.asAdmin<{ n: number }>(
        `select (select count(*) from public.draft_keys where draft_id = $1)::int
              + (select count(*) from public.draft_versions where draft_id = $1)::int as n`,
        [gone.draft_id],
      );
      expect(orphans[0]!.n).toBe(0);
      for (const id of [old.draft_id, keep.draft_id, keepLater.draft_id]) {
        const kept = await t.asAdmin<{ k: number; v: number }>(
          `select (select count(*) from public.draft_keys where draft_id = $1)::int as k,
                  (select count(*) from public.draft_versions where draft_id = $1)::int as v`,
          [id],
        );
        expect(kept[0]!.k).toBe(1);
        expect(kept[0]!.v).toBe(id === keepLater.draft_id ? 0 : 1);
      }
    } finally {
      await resetNow();
    }
  });

  it("cannot be executed by authenticated or anon", async () => {
    await expect(
      t.asUser(a, "select public.purge_expired_drafts()"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      t.asAnon("select public.purge_expired_drafts()"),
    ).rejects.toThrow(/permission denied/);
  });
});
