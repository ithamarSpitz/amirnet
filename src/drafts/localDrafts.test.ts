import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LocalDraftError,
  openLocalDrafts,
  requestPersistence,
  type LocalDraft,
} from "./localDrafts.ts";

function draft(id: string, over: Partial<LocalDraft> = {}): LocalDraft {
  return {
    draftId: id,
    writerId: "writer-a",
    contentHash: "hash-a",
    version: 1,
    baseVersion: 0,
    iv: new Uint8Array([1, 2, 3]),
    ciphertext: new Uint8Array([9, 8, 7, 6]),
    expiresAt: "2030-01-01T00:00:00.000Z",
    savedAt: "2026-01-01T00:00:00.000Z",
    sync: "local",
    ...over,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("localDrafts", () => {
  it("put/get round-trips bytes and replaces on second put", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    await db.put(draft("a"));
    const got = await db.get("a");
    expect(Array.from(got!.ciphertext)).toEqual([9, 8, 7, 6]);
    expect(Array.from(got!.iv)).toEqual([1, 2, 3]);
    await db.put(draft("a", { version: 2, ciphertext: new Uint8Array([5]) }));
    expect((await db.list()).length).toBe(1);
    const next = await db.get("a");
    expect(next!.version).toBe(2);
    expect(Array.from(next!.ciphertext)).toEqual([5]);
  });

  it("lists all and deletes one", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    await db.put(draft("a"));
    await db.put(draft("b"));
    expect((await db.list()).map((d) => d.draftId).sort()).toEqual(["a", "b"]);
    await db.delete("a");
    expect((await db.list()).map((d) => d.draftId)).toEqual(["b"]);
    expect(await db.get("a")).toBeUndefined();
  });

  it("marks an acknowledged record in the same transaction only when it still matches", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    await db.put(draft("a"));
    expect(
      await db.markCloudIfMatch("a", {
        writerId: "other-tab",
        contentHash: "hash-a",
        version: 1,
      }),
    ).toBe(false);
    expect((await db.get("a"))?.sync).toBe("local");

    expect(
      await db.markCloudIfMatch("a", {
        writerId: "writer-a",
        contentHash: "hash-a",
        version: 1,
      }),
    ).toBe(true);
    expect(await db.get("a")).toMatchObject({
      sync: "cloud",
      baseVersion: 1,
    });
  });

  it("does not let an acknowledgement erase a concurrently queued newer tab record", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    const old = draft("a");
    const newer = draft("a", {
      writerId: "writer-b",
      contentHash: "hash-b",
      ciphertext: new Uint8Array([4, 5, 6]),
    });
    await db.put(old);
    await Promise.all([
      db.markCloudIfMatch("a", old),
      db.put(newer),
    ]);
    expect(await db.get("a")).toMatchObject({
      writerId: "writer-b",
      contentHash: "hash-b",
      sync: "local",
    });
  });

  it("deleteExpired removes records at or past serverNow", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    const now = new Date("2027-01-01T00:00:00.000Z");
    await db.put(draft("past", { expiresAt: "2026-12-31T23:59:59.000Z" }));
    await db.put(draft("exact", { expiresAt: now.toISOString() }));
    await db.put(draft("future", { expiresAt: "2027-01-01T00:00:01.000Z" }));
    expect(await db.deleteExpired(now)).toBe(2);
    expect((await db.list()).map((d) => d.draftId)).toEqual(["future"]);
  });

  it("stores exactly the LocalDraft fields, no key or text", async () => {
    const factory = new IDBFactory();
    const db = await openLocalDrafts(factory);
    await db.put(draft("a"));
    const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const open = factory.open("amirnet-drafts", 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const r = open.result.transaction("drafts").objectStore("drafts").get("a");
        r.onsuccess = () => resolve(r.result as Record<string, unknown>);
        r.onerror = () => reject(r.error);
      };
    });
    expect(Object.keys(raw).sort()).toEqual(Object.keys(draft("a")).sort());
    expect(raw).not.toHaveProperty("key");
    expect(raw).not.toHaveProperty("text");
  });

  it("rejects with unavailable when no IndexedDB exists", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(openLocalDrafts()).rejects.toMatchObject({
      name: "LocalDraftError",
      code: "unavailable",
    });
  });

  it("maps QuotaExceededError from put to quota", async () => {
    const quota = new DOMException("full", "QuotaExceededError");
    const tx = {
      error: null,
      objectStore: () => ({
        put: () => {
          throw quota;
        },
      }),
    };
    const fakeDb = { objectStoreNames: { contains: () => true }, transaction: () => tx };
    const factory = {
      open: () => {
        const req: Record<string, unknown> = { result: fakeDb };
        queueMicrotask(() => (req.onsuccess as () => void)());
        return req;
      },
    } as unknown as IDBFactory;
    const db = await openLocalDrafts(factory);
    const err = await db.put(draft("a")).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LocalDraftError);
    expect((err as LocalDraftError).code).toBe("quota");
  });

  it("rejects a bad put on a real transaction without an uncaught error", async () => {
    const db = await openLocalDrafts(new IDBFactory());
    const bad = { version: 1 } as unknown as LocalDraft;
    const err = await db.put(bad).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LocalDraftError);
    expect((err as LocalDraftError).code).toBe("write_failed");
    await new Promise((r) => setTimeout(r, 20));
    expect(await db.list()).toEqual([]);
  });

  it("maps a request-level QuotaExceededError (tx.error still null) to quota", async () => {
    const quota = new DOMException("full", "QuotaExceededError");
    const tx: Record<string, unknown> = {
      error: null,
      abort: () => {},
      objectStore: () => ({
        put: () => {
          queueMicrotask(() => {
            (tx.onerror as (ev: unknown) => void)({ target: { error: quota } });
            (tx.onabort as () => void)();
          });
        },
      }),
    };
    const fakeDb = { objectStoreNames: { contains: () => true }, transaction: () => tx };
    const factory = {
      open: () => {
        const req: Record<string, unknown> = { result: fakeDb };
        queueMicrotask(() => (req.onsuccess as () => void)());
        return req;
      },
    } as unknown as IDBFactory;
    const db = await openLocalDrafts(factory);
    const err = await db.put(draft("a")).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LocalDraftError);
    expect((err as LocalDraftError).code).toBe("quota");
  });
});

describe("requestPersistence", () => {
  it("is unavailable without navigator.storage", async () => {
    vi.stubGlobal("navigator", {});
    expect(await requestPersistence()).toBe("unavailable");
  });

  it("returns granted or denied from persist()", async () => {
    for (const [granted, expected] of [
      [true, "granted"],
      [false, "denied"],
    ] as const) {
      vi.stubGlobal("navigator", {
        storage: {
          persisted: async () => false,
          persist: async () => granted,
        },
      });
      expect(await requestPersistence()).toBe(expected);
    }
  });
});
