import { describe, expect, it } from "vitest";
import type { DbClient } from "../data/supabaseStore";
import { StoreError } from "../data/learningStore";
import type { DraftStore } from "./draftStore";
import { createMemoryDraftStore } from "./memoryDraftStore";
import { base64ToBytes, bytesToBase64, createSupabaseDraftStore } from "./supabaseDraftStore";

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-01T10:00:00.000Z");

// Fake DbClient that runs the RPCs against a memory store.
function fakeClient(mem: DraftStore, hooks: { fail?: () => unknown } = {}): DbClient {
  const iso = (d: Date) => d.toISOString();
  return {
    from: () => ({ select: async () => ({ data: [], error: null }) }),
    async rpc(fn, a = {}) {
      if (hooks.fail) throw hooks.fail();
      try {
        switch (fn) {
          case "start_draft": {
            const r = await mem.startDraft(a.p_task_slot_id as string);
            return {
              data: [{ draft_id: r.draftId, created_at: iso(r.createdAt), expires_at: iso(r.expiresAt), key_b64: bytesToBase64(r.key) }],
              error: null,
            };
          }
          case "get_draft_key":
            return { data: bytesToBase64(await mem.getKey(a.p_draft_id as string)), error: null };
          case "save_draft_version": {
            const r = await mem.saveVersion(
              a.p_draft_id as string,
              a.p_version as number,
              base64ToBytes(a.p_iv_b64),
              base64ToBytes(a.p_ciphertext_b64),
            );
            return { data: iso(r.savedAt), error: null };
          }
          case "get_draft": {
            const v = await mem.getLatest(a.p_draft_id as string);
            return {
              data: v ? [{ version: v.version, iv_b64: bytesToBase64(v.iv), ciphertext_b64: bytesToBase64(v.ciphertext), saved_at: iso(v.savedAt) }] : [],
              error: null,
            };
          }
          case "list_drafts":
            return {
              data: (await mem.listDrafts()).map((d) => ({
                draft_id: d.draftId,
                task_slot_id: d.taskSlotId,
                created_at: iso(d.createdAt),
                expires_at: iso(d.expiresAt),
                latest_version: d.latestVersion,
              })),
              error: null,
            };
          case "server_now":
            return { data: iso(await mem.serverNow()), error: null };
        }
        return { data: null, error: { message: "unknown" } };
      } catch (e) {
        if (e instanceof StoreError) return { data: null, error: { message: e.code } };
        throw e;
      }
    },
  };
}

type Clock = { t: Date };
const makers: [string, (c: Clock) => DraftStore][] = [
  ["memory", (c) => createMemoryDraftStore({ now: () => c.t })],
  ["supabase over fake client", (c) => createSupabaseDraftStore(fakeClient(createMemoryDraftStore({ now: () => c.t })))],
];

const iv = new Uint8Array(12).fill(7);
const ct = (n = 32) => Uint8Array.from({ length: n }, (_, i) => (i * 5) % 256);

async function code(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as StoreError).code;
  }
  return "none";
}

describe.each(makers)("DraftStore contract: %s", (_n, make) => {
  it("startDraft is idempotent per slot", async () => {
    const s = make({ t: T0 });
    const a = await s.startDraft("slot-1");
    const b = await s.startDraft("slot-1");
    expect(b).toEqual(a);
    expect(a.key.length).toBe(32);
    expect(a.expiresAt.getTime() - a.createdAt.getTime()).toBe(30 * DAY);
    const c = await s.startDraft("slot-2");
    expect(c.draftId).not.toBe(a.draftId);
  });

  it("saves versions in order and rejects repeats", async () => {
    const s = make({ t: T0 });
    const d = await s.startDraft("slot-1");
    expect(await s.getLatest(d.draftId)).toBeNull();
    await s.saveVersion(d.draftId, 1, iv, ct(20));
    await s.saveVersion(d.draftId, 2, iv, ct(40));
    expect(await code(s.saveVersion(d.draftId, 2, iv, ct()))).toBe("version_conflict");
    expect(await code(s.saveVersion(d.draftId, 4, iv, ct()))).toBe("version_conflict");
    const v = await s.getLatest(d.draftId);
    expect(v?.version).toBe(2);
    expect(Array.from(v!.ciphertext)).toEqual(Array.from(ct(40)));
    expect(Array.from(v!.iv)).toEqual(Array.from(iv));
    expect(await s.getKey(d.draftId)).toEqual(d.key);
    expect((await s.listDrafts())[0]?.latestVersion).toBe(2);
  });

  it("rejects bad sizes and unknown ids", async () => {
    const s = make({ t: T0 });
    const d = await s.startDraft("slot-1");
    expect(await code(s.saveVersion(d.draftId, 1, new Uint8Array(11), ct()))).toBe("invalid_input");
    expect(await code(s.saveVersion(d.draftId, 1, iv, ct(15)))).toBe("invalid_input");
    expect(await code(s.saveVersion(d.draftId, 1, iv, ct(65537)))).toBe("invalid_input");
    const unknown = "00000000-0000-4000-8000-000000000000";
    expect(await code(s.getKey(unknown))).toBe("not_found");
    expect(await code(s.getLatest(unknown))).toBe("not_found");
  });

  it("refuses everything at expiresAt", async () => {
    const c = { t: T0 };
    const s = make(c);
    const d = await s.startDraft("slot-1");
    await s.saveVersion(d.draftId, 1, iv, ct());
    c.t = new Date(d.expiresAt.getTime() - 1);
    expect(await s.getKey(d.draftId)).toEqual(d.key);
    expect(await s.listDrafts()).toHaveLength(1);
    c.t = d.expiresAt;
    expect(await code(s.getKey(d.draftId))).toBe("expired");
    expect(await code(s.getLatest(d.draftId))).toBe("expired");
    expect(await code(s.saveVersion(d.draftId, 2, iv, ct()))).toBe("expired");
    expect(await code(s.startDraft("slot-1"))).toBe("expired");
    expect(await s.listDrafts()).toEqual([]);
  });

  it("serverNow returns the clock", async () => {
    expect(await make({ t: T0 }).serverNow()).toEqual(T0);
  });
});

describe("supabase draft store specifics", () => {
  it("round-trips bytes 0-255 through base64", () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(base64ToBytes(bytesToBase64(all))).toEqual(all);
  });

  it("accepts a single object or a row array", async () => {
    const row = { draft_id: "d1", created_at: T0.toISOString(), expires_at: T0.toISOString(), key_b64: bytesToBase64(new Uint8Array(32)) };
    for (const data of [row, [row]]) {
      const s = createSupabaseDraftStore({
        from: () => ({ select: async () => ({ data: [], error: null }) }),
        rpc: async () => ({ data, error: null }),
      });
      expect((await s.startDraft("x")).draftId).toBe("d1");
    }
  });

  it("maps PostgREST errors and TypeError", async () => {
    const mk = (rpc: DbClient["rpc"]) =>
      createSupabaseDraftStore({ from: () => ({ select: async () => ({ data: [], error: null }) }), rpc });
    for (const m of ["expired", "version_conflict"]) {
      const s = mk(async () => ({ data: null, error: { code: "P0001", message: m } }));
      expect(await code(s.getKey("d"))).toBe(m);
    }
    const off = mk(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await code(off.getKey("d"))).toBe("offline");
  });
});
