import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { StoreError } from "../data/learningStore";
import { decryptDraft, encryptDraft, importDraftKey } from "./crypto";
import { createDraftSession, type DraftSessionState } from "./draftSession";
import type { DraftStore } from "./draftStore";
import { openLocalDrafts, type LocalDrafts } from "./localDrafts";
import { createMemoryDraftStore } from "./memoryDraftStore";

const T0 = new Date("2026-12-01T10:00:00.000Z");

function setup() {
  let now = T0;
  let offline = false;
  const mem = createMemoryDraftStore({ now: () => now });
  const guard =
    <A extends unknown[], R>(f: (...a: A) => Promise<R>) =>
    async (...a: A): Promise<R> => {
      if (offline) throw new StoreError("offline");
      return f(...a);
    };
  // Optional gate: holds the next cloud save until released.
  let gate: { entered: () => void; wait: Promise<void> } | null = null;
  const hold = () => {
    let release!: () => void;
    let entered!: () => void;
    const enteredP = new Promise<void>((r) => (entered = r));
    const wait = new Promise<void>((r) => (release = r));
    gate = { entered, wait };
    return { entered: enteredP, release };
  };
  const saveVersion = guard(
    async (...a: Parameters<typeof mem.saveVersion>) => {
      const g = gate;
      if (g) {
        gate = null;
        g.entered();
        await g.wait;
      }
      return mem.saveVersion(...a);
    },
  );
  const store: DraftStore = {
    startDraft: guard(mem.startDraft),
    getKey: guard(mem.getKey),
    saveVersion,
    getLatest: guard(mem.getLatest),
    listDrafts: guard(mem.listDrafts),
    serverNow: guard(mem.serverNow),
  };
  let timer: (() => void | Promise<void>) | null = null;
  const schedule = (fn: () => void | Promise<void>) => {
    timer = fn;
    return () => {
      if (timer === fn) timer = null;
    };
  };
  const flush = async () => {
    const f = timer;
    timer = null;
    await f?.();
  };
  return {
    mem,
    store,
    schedule,
    flush,
    hold,
    setOffline: (v: boolean) => (offline = v),
    setNow: (d: Date) => (now = d),
  };
}

type Env = ReturnType<typeof setup>;

async function mk(env: Env) {
  const l = await openLocalDrafts(new IDBFactory());
  const states: DraftSessionState[] = [];
  const session = createDraftSession({
    store: env.store,
    local: l,
    taskSlotId: "slot-1",
    schedule: env.schedule,
    onChange: (s) => states.push(s),
  });
  return { l, session, states };
}

async function serverText(env: Env, draftId: string) {
  const latest = await env.mem.getLatest(draftId);
  const key = await importDraftKey(await env.mem.getKey(draftId));
  return latest
    ? decryptDraft(key, draftId, latest.version, latest.iv, latest.ciphertext)
    : null;
}

async function otherDeviceSave(
  env: Env,
  draftId: string,
  version: number,
  text: string,
) {
  const key = await importDraftKey(await env.mem.getKey(draftId));
  const enc = await encryptDraft(key, draftId, version, text);
  await env.mem.saveVersion(draftId, version, enc.iv, enc.ciphertext);
}

function sessionOver(env: Env, l: LocalDrafts, store: DraftStore = env.store) {
  return createDraftSession({
    store,
    local: l,
    taskSlotId: "slot-1",
    schedule: env.schedule,
  });
}

describe("draftSession", () => {
  it("saves to the device first, then the cloud", async () => {
    const env = setup();
    const { session, states, l } = await mk(env);
    await session.start();
    expect(session.state.status).toBe("ready");
    await session.update("alpha");
    expect(session.state.status).toBe("saved_device");
    const info = (await env.mem.listDrafts())[0]!;
    expect(info.latestVersion).toBeNull();
    expect((await l.get(info.draftId))?.sync).toBe("local");
    await env.flush();
    expect(session.state.status).toBe("saved_cloud");
    expect(await serverText(env, info.draftId)).toBe("alpha");
    const seq = states.map((s) => s.status).filter((s, i, a) => s !== a[i - 1]);
    expect(seq.slice(-3)).toEqual([
      "saving_device",
      "saved_device",
      "saved_cloud",
    ]);
  });

  it("keeps a device-only copy when offline and pushes it on the next start", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("beta");
    env.setOffline(true);
    await env.flush();
    expect(session.state.status).toBe("saved_device");
    expect(session.state.deviceOnly).toBe(true);
    env.setOffline(false);
    await session.start();
    expect(session.state.status).toBe("saved_cloud");
    expect(session.state.text).toBe("beta");
    const info = (await env.mem.listDrafts())[0]!;
    expect(await serverText(env, info.draftId)).toBe("beta");
    const s2 = createDraftSession({
      store: env.store,
      local: l,
      taskSlotId: "slot-1",
      schedule: env.schedule,
    });
    await s2.start();
    expect(s2.state.text).toBe("beta");
  });

  it("start while offline is locked and decrypts nothing", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("gamma");
    env.setOffline(true);
    const s2 = createDraftSession({
      store: env.store,
      local: l,
      taskSlotId: "slot-1",
      schedule: env.schedule,
    });
    await s2.start();
    expect(s2.state.status).toBe("offline_locked");
    expect(s2.state.text).toBe("");
    await s2.update("ignored");
    expect(s2.state.text).toBe("");
  });

  it("enters conflict and loses nothing; choose saves version 3", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("one");
    await env.flush();
    const info = (await env.mem.listDrafts())[0]!;
    // another device saves version 2 straight to the server
    const key = await importDraftKey(await env.mem.getKey(info.draftId));
    const enc = await encryptDraft(key, info.draftId, 2, "two-other");
    await env.mem.saveVersion(info.draftId, 2, enc.iv, enc.ciphertext);

    await session.update("device-two");
    await env.flush();
    expect(session.state.status).toBe("conflict");
    expect(session.state.conflict).toEqual({
      device: "device-two",
      cloud: "two-other",
    });
    await session.update("blocked");
    expect(session.state.text).toBe("device-two");
    expect((await l.get(info.draftId))?.sync).toBe("local");
    await session.choose("device");
    expect(session.state.status).toBe("saved_cloud");
    expect(session.state.conflict).toBeNull();
    expect((await env.mem.listDrafts())[0]!.latestVersion).toBe(3);
    expect(await serverText(env, info.draftId)).toBe("device-two");
  });

  it("expires at start and removes the local copy", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("delta");
    await env.flush();
    const info = (await env.mem.listDrafts())[0]!;
    env.setNow(info.expiresAt);
    await session.start();
    expect(session.state.status).toBe("expired");
    expect(session.state.text).toBe("");
    expect(session.state.expiresAt).toBeNull();
    expect(await l.get(info.draftId)).toBeUndefined();
  });

  it("close drops the text and ignores updates", async () => {
    const env = setup();
    const { session } = await mk(env);
    await session.start();
    await session.update("eps");
    session.close();
    expect(session.state.text).toBe("");
    await session.update("again");
    expect(session.state.text).toBe("");
  });
  it("keeps text typed during an in-flight save that hits a conflict", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("one");
    await env.flush();
    const id = (await env.mem.listDrafts())[0]!.draftId;
    await otherDeviceSave(env, id, 2, "two-other");
    await session.update("two-device");
    const held = env.hold();
    const flushing = env.flush();
    await held.entered;
    const typing = session.update("typed-during-save");
    held.release();
    await Promise.all([flushing, typing]);
    expect(session.state.status).toBe("conflict");
    expect(session.state.text).toBe("typed-during-save");
    expect(session.state.conflict).toEqual({
      device: "typed-during-save",
      cloud: "two-other",
    });
    const rec = (await l.get(id))!;
    const key = await importDraftKey(await env.mem.getKey(id));
    expect(
      await decryptDraft(key, id, rec.version, rec.iv, rec.ciphertext),
    ).toBe("typed-during-save");
    expect(rec.sync).toBe("local");
    await session.choose("device");
    expect(await serverText(env, id)).toBe("typed-during-save");
  });

  it("a fresh session over the same local store pushes an unsynced record", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("epsilon");
    env.setOffline(true);
    await env.flush();
    expect(session.state.deviceOnly).toBe(true);
    env.setOffline(false);
    const s2 = sessionOver(env, l);
    await s2.start();
    expect(s2.state.status).toBe("saved_cloud");
    expect(s2.state.text).toBe("epsilon");
    const info = (await env.mem.listDrafts())[0]!;
    expect(info.latestVersion).toBe(1);
    expect(await serverText(env, info.draftId)).toBe("epsilon");
    expect((await l.get(info.draftId))?.sync).toBe("cloud");
  });

  it("start finds a newer server version beside unsynced device text", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("device-one");
    const id = (await env.mem.listDrafts())[0]!.draftId;
    await otherDeviceSave(env, id, 1, "cloud-one");
    const s2 = sessionOver(env, l);
    await s2.start();
    expect(s2.state.status).toBe("conflict");
    expect(s2.state.conflict).toEqual({
      device: "device-one",
      cloud: "cloud-one",
    });
    expect(await serverText(env, id)).toBe("cloud-one");
    await s2.choose("cloud");
    expect(s2.state.status).toBe("saved_cloud");
    expect(s2.state.text).toBe("cloud-one");
    expect(s2.state.conflict).toBeNull();
    expect((await env.mem.listDrafts())[0]!.latestVersion).toBe(2);
    expect(await serverText(env, id)).toBe("cloud-one");
  });

  it("a server version below the local base version is a conflict", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("zeta");
    await env.flush();
    const behind: DraftStore = {
      ...env.store,
      getLatest: async () => null,
    };
    const s2 = sessionOver(env, l, behind);
    await s2.start();
    expect(s2.state.status).toBe("conflict");
    expect(s2.state.conflict).toEqual({ device: "zeta", cloud: "" });
  });

  it("a decryption failure gives error and keeps the local record", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("eta");
    await env.flush();
    const id = (await env.mem.listDrafts())[0]!.draftId;
    const rec = (await l.get(id))!;
    const bad = new Uint8Array(rec.ciphertext);
    bad[0] = bad[0]! ^ 0xff;
    await l.put({ ...rec, ciphertext: bad });
    const s2 = sessionOver(env, l);
    await s2.start();
    expect(s2.state.status).toBe("error");
    expect(s2.state.text).toBe("");
    expect(await l.get(id)).toBeDefined();
  });

  it("expired raised by a cloud save clears the text and the local record", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("theta");
    const id = (await env.mem.listDrafts())[0]!.draftId;
    env.setNow(new Date(T0.getTime() + 30 * 24 * 3600 * 1000));
    await env.flush();
    expect(session.state.status).toBe("expired");
    expect(session.state.text).toBe("");
    expect(session.state.expiresAt).toBeNull();
    expect(await l.get(id)).toBeUndefined();
    await session.update("after");
    expect(session.state.text).toBe("");
  });

  it("expired raised by startDraft clears the text and the local record", async () => {
    const env = setup();
    let expire = false;
    const store: DraftStore = {
      ...env.store,
      startDraft: async (slot) => {
        if (expire) throw new StoreError("expired");
        return env.store.startDraft(slot);
      },
    };
    const l = await openLocalDrafts(new IDBFactory());
    const session = sessionOver(env, l, store);
    await session.start();
    await session.update("iota");
    await env.flush();
    const id = (await env.mem.listDrafts())[0]!.draftId;
    expire = true;
    await session.start();
    expect(session.state.status).toBe("expired");
    expect(session.state.text).toBe("");
    expect(session.state.expiresAt).toBeNull();
    expect(await l.get(id)).toBeUndefined();
  });

  it("start deletes expired local records", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await l.put({
      draftId: "stale",
      writerId: "old-session",
      contentHash: "old-envelope",
      version: 1,
      baseVersion: 0,
      iv: new Uint8Array(12),
      ciphertext: new Uint8Array(20),
      expiresAt: new Date(T0.getTime() - 1000).toISOString(),
      savedAt: T0.toISOString(),
      sync: "local",
    });
    await session.start();
    expect(await l.get("stale")).toBeUndefined();
  });
});

describe("review fixes (Codex, 2026-12-13)", () => {
  it("persists a newer edit locally while the previous upload is stalled", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("first");
    const id = (await env.mem.listDrafts())[0]!.draftId;
    const held = env.hold();
    const uploading = env.flush();
    await held.entered;

    await session.update("newer while stalled");
    const rec = (await l.get(id))!;
    const key = await importDraftKey(await env.mem.getKey(id));
    expect(await decryptDraft(key, id, rec.version, rec.iv, rec.ciphertext)).toBe(
      "newer while stalled",
    );
    expect(rec.sync).toBe("local");

    held.release();
    await uploading;
    expect(session.state.status).toBe("saved_device");
    expect(session.state.text).toBe("newer while stalled");
  });

  it("two sessions sharing IndexedDB upload only their own ciphertext", async () => {
    const env = setup();
    const local = await openLocalDrafts(new IDBFactory());
    const first = sessionOver(env, local);
    const second = sessionOver(env, local);
    await Promise.all([first.start(), second.start()]);
    await first.update("first tab");
    const held = env.hold();
    const uploading = env.flush();
    await held.entered;
    await second.update("second tab");
    held.release();
    await uploading;

    const id = (await env.mem.listDrafts())[0]!.draftId;
    expect(await serverText(env, id)).toBe("first tab");
    expect(first.state.status).toBe("saved_cloud");
    expect(first.state.text).toBe("first tab");
    expect(second.state.status).toBe("saved_device");
    expect(second.state.text).toBe("second tab");
    const rec = (await local.get(id))!;
    const key = await importDraftKey(await env.mem.getKey(id));
    expect(await decryptDraft(key, id, rec.version, rec.iv, rec.ciphertext)).toBe(
      "second tab",
    );
  });

  it("focus and visibility resume re-check server expiry while an upload is pending", async () => {
    const env = setup();
    const documentEvents = new EventTarget();
    const fakeDocument = Object.assign(documentEvents, {
      visibilityState: "visible",
    });
    const windowEvents = new EventTarget();
    const oldDocument = globalThis.document;
    const oldWindow = globalThis.window;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: fakeDocument,
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: windowEvents,
    });
    try {
      const { session, l } = await mk(env);
      await session.start();
      await session.update("must disappear");
      windowEvents.dispatchEvent(new Event("focus"));
      expect(session.state.text).toBe("");
      await vi.waitFor(() => expect(session.state.text).toBe("must disappear"));
      await session.update("must disappear");
      const id = (await env.mem.listDrafts())[0]!.draftId;
      const expiry = (await env.mem.listDrafts())[0]!.expiresAt;
      const held = env.hold();
      const uploading = env.flush();
      await held.entered;
      env.setNow(expiry);
      fakeDocument.visibilityState = "hidden";
      documentEvents.dispatchEvent(new Event("visibilitychange"));
      expect(session.state.text).toBe("");
      fakeDocument.visibilityState = "visible";
      documentEvents.dispatchEvent(new Event("visibilitychange"));
      await vi.waitFor(() => expect(session.state.status).toBe("expired"));
      expect(session.state.text).toBe("");
      held.release();
      await uploading;
      expect(session.state.status).toBe("expired");
      expect(await l.get(id)).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: oldDocument,
      });
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: oldWindow,
      });
    }
  });

  it("does not restore plaintext when closed during startup decryption", async () => {
    const env = setup();
    const { session, l } = await mk(env);
    await session.start();
    await session.update("startup plaintext");
    await env.flush();

    let entered!: () => void;
    let release!: () => void;
    const decrypting = new Promise<void>((resolve) => (entered = resolve));
    const released = new Promise<void>((resolve) => (release = resolve));
    const original = globalThis.crypto.subtle.decrypt.bind(globalThis.crypto.subtle);
    const spy = vi.spyOn(globalThis.crypto.subtle, "decrypt").mockImplementation(
      async (...args: Parameters<SubtleCrypto["decrypt"]>) => {
        entered();
        await released;
        return original(...args);
      },
    );
    try {
      const reopening = sessionOver(env, l);
      const starting = reopening.start();
      await decrypting;
      reopening.close();
      release();
      await starting;
      expect(reopening.state.text).toBe("");
      expect(reopening.state.conflict).toBeNull();
      await reopening.update("ignored");
      expect(reopening.state.text).toBe("");
    } finally {
      spy.mockRestore();
    }
  });

  it("never shows saved_cloud while a newer edit is still being written", async () => {
    const env = setup();
    const { session } = await mk(env);
    await session.start();
    await session.update("first");
    const held = env.hold();
    const flushing = env.flush();
    await held.entered;
    const typing = session.update("second");
    held.release();
    await Promise.all([flushing, typing]);
    expect(session.state.status).toBe("saved_device");
    expect(session.state.text).toBe("second");
  });

  it("keeps an edit accepted just before close on the device", async () => {
    const env = setup();
    const { l, session } = await mk(env);
    await session.start();
    const id = (await env.mem.listDrafts())[0]!.draftId;
    const typing = session.update("kept");
    session.close();
    await typing;
    const rec = (await l.get(id))!;
    const key = await importDraftKey(await env.mem.getKey(id));
    expect(await decryptDraft(key, id, rec.version, rec.iv, rec.ciphertext)).toBe("kept");
    expect(rec.sync).toBe("local");
  });

  it("does not revive a session closed during start", async () => {
    const env = setup();
    const { session } = await mk(env);
    const starting = session.start();
    session.close();
    await starting;
    await session.update("ignored");
    expect(session.state.status).toBe("loading");
    expect(session.state.text).toBe("");
  });

  it("expires an open session at the server expiry", async () => {
    const env = setup();
    const { session } = await mk(env);
    await session.start();
    expect(session.state.status).toBe("ready");
    const realNow = Date.now;
    try {
      const shifted = realNow() + 31 * 86_400_000;
      Date.now = () => shifted;
      await env.flush();
      await new Promise((r) => setTimeout(r, 0));
      await session.update("too late");
    } finally {
      Date.now = realNow;
    }
    expect(session.state.status).toBe("expired");
    expect(session.state.text).toBe("");
  });
});
