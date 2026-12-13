// One draft session keeps a piece of writing safe (spec §10, DEC-18): device save first,
// cloud save shortly after, reconcile on reconnect without overwriting, close at expiry.

import { StoreError } from "../data/learningStore";
import { decryptDraft, encryptDraft, importDraftKey } from "./crypto";
import type { DraftStore } from "./draftStore";
import type { LocalDraft, LocalDrafts } from "./localDrafts";

export type DraftStatus =
  | "loading"
  | "ready"
  | "saving_device"
  | "saved_device"
  | "saved_cloud"
  | "offline_locked"
  | "conflict"
  | "expired"
  | "error";

export type DraftSessionState = {
  status: DraftStatus;
  text: string;
  expiresAt: Date | null;
  conflict: { device: string; cloud: string } | null;
  deviceOnly: boolean;
};

export type Schedule = (
  fn: () => void | Promise<void>,
  ms: number,
) => () => void;

export type DraftSession = {
  start(): Promise<void>;
  update(text: string): Promise<void>;
  choose(which: "device" | "cloud"): Promise<void>;
  close(): void;
  readonly state: DraftSessionState;
};

const defaultSchedule: Schedule = (fn, ms) => {
  const id = setTimeout(() => void fn(), ms);
  return () => clearTimeout(id);
};

const is = (e: unknown, code: string) =>
  e instanceof StoreError && e.code === code;

export function createDraftSession(opts: {
  store: DraftStore;
  local: LocalDrafts;
  taskSlotId: string;
  debounceMs?: number;
  schedule?: Schedule;
  onChange?: (s: DraftSessionState) => void;
}): DraftSession {
  const { store, local, taskSlotId } = opts;
  const debounceMs = opts.debounceMs ?? 2000;
  const schedule = opts.schedule ?? defaultSchedule;

  let state: DraftSessionState = {
    status: "loading",
    text: "",
    expiresAt: null,
    conflict: null,
    deviceOnly: false,
  };
  let key: CryptoKey | null = null; // memory only
  let draftId: string | null = null;
  let baseVersion = 0;
  let conflictBase = 0;
  let active = false; // update() accepted
  let cancelTimer: (() => void) | null = null;
  let cancelExpiry: (() => void) | null = null;
  let chain: Promise<unknown> = Promise.resolve();
  // Bumped by start() and close(): an older start() must not revive a closed session.
  let generation = 0;
  // Edits accepted by update() whose device write has not finished yet.
  let pendingEdits = 0;
  // Server time minus device time, measured at start.
  let clockOffsetMs = 0;
  // One timer may not exceed setTimeout's limit, so long waits re-check hourly.
  const EXPIRY_CHECK_MAX_MS = 3_600_000;

  function set(patch: Partial<DraftSessionState>) {
    state = { ...state, ...patch };
    opts.onChange?.(snapshot());
  }
  const snapshot = (): DraftSessionState => ({
    ...state,
    expiresAt: state.expiresAt ? new Date(state.expiresAt) : null,
    conflict: state.conflict ? { ...state.conflict } : null,
  });

  function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const p = chain.then(fn);
    chain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  function clearTimer() {
    cancelTimer?.();
    cancelTimer = null;
  }

  function clearExpiry() {
    cancelExpiry?.();
    cancelExpiry = null;
  }

  /** Shuts the draft at its server expiry even while the screen stays open. */
  function armExpiry() {
    clearExpiry();
    const at = state.expiresAt;
    if (!at) return;
    const left = at.getTime() - (Date.now() + clockOffsetMs);
    if (left <= 0) {
      void enqueue(expire);
      return;
    }
    cancelExpiry = schedule(armExpiry, Math.min(left, EXPIRY_CHECK_MAX_MS));
  }

  const sameBytes = (a: Uint8Array, b: Uint8Array) =>
    a.length === b.length && a.every((x, i) => x === b[i]);

  async function expire() {
    const id = draftId;
    clearTimer();
    clearExpiry();
    key = null;
    active = false;
    set({
      status: "expired",
      text: "",
      expiresAt: null,
      conflict: null,
      deviceOnly: false,
    });
    if (id) {
      try {
        await local.delete(id);
      } catch {
        // best effort; the key is already gone
      }
    }
  }

  function fail() {
    set({ status: "error" });
  }

  async function writeLocal(
    version: number,
    base: number,
    text: string,
    k: CryptoKey = key!,
  ) {
    const enc = await encryptDraft(k, draftId!, version, text);
    const rec: LocalDraft = {
      draftId: draftId!,
      version,
      baseVersion: base,
      iv: enc.iv,
      ciphertext: enc.ciphertext,
      expiresAt: state.expiresAt!.toISOString(),
      savedAt: new Date().toISOString(),
      sync: "local",
    };
    await local.put(rec);
  }

  async function enterConflict(rec: LocalDraft) {
    const latest = await store.getLatest(draftId!);
    const device = await decryptDraft(
      key!,
      draftId!,
      rec.version,
      rec.iv,
      rec.ciphertext,
    );
    const cloud = latest
      ? await decryptDraft(
          key!,
          draftId!,
          latest.version,
          latest.iv,
          latest.ciphertext,
        )
      : "";
    conflictBase = latest?.version ?? 0;
    clearTimer();
    active = false;
    set({ status: "conflict", text: device, conflict: { device, cloud } });
  }

  /** Sends the current unsynced local record. Runs inside the queue. */
  async function cloudSave() {
    if (
      !key ||
      !draftId ||
      state.status === "conflict" ||
      state.status === "expired"
    )
      return;
    try {
      const rec = await local.get(draftId);
      if (!rec || rec.sync === "cloud") return;
      try {
        await store.saveVersion(draftId, rec.version, rec.iv, rec.ciphertext);
      } catch (e) {
        if (is(e, "offline")) {
          set({ status: "saved_device", deviceOnly: true });
          return;
        }
        if (is(e, "version_conflict")) {
          await enterConflict(rec);
          return;
        }
        throw e;
      }
      baseVersion = rec.version;
      // Mark the device copy synced only if it is still the copy that was uploaded: another
      // tab or a newer edit may have replaced it during the upload.
      const cur = await local.get(draftId);
      const unchanged = !!cur && cur.version === rec.version && sameBytes(cur.iv, rec.iv);
      if (unchanged) {
        await local.put({ ...rec, baseVersion: rec.version, sync: "cloud" });
      }
      if (unchanged && pendingEdits === 0) {
        set({ status: "saved_cloud", deviceOnly: false });
      } else if (state.status === "saved_cloud") {
        set({ status: "saved_device" });
      }
    } catch (e) {
      if (is(e, "expired")) await expire();
      else if (is(e, "offline"))
        set({ status: "saved_device", deviceOnly: true });
      else fail();
    }
  }

  async function reconcile(rec: LocalDraft | undefined) {
    const id = draftId!;
    const latest = await store.getLatest(id);
    const v = latest?.version ?? 0;
    const cloudText = async () =>
      latest
        ? decryptDraft(key!, id, latest.version, latest.iv, latest.ciphertext)
        : "";

    if (!rec) {
      baseVersion = v;
      active = true;
      if (latest) set({ status: "saved_cloud", text: await cloudText() });
      else set({ status: "ready" });
      return;
    }
    const localText = () =>
      decryptDraft(key!, id, rec.version, rec.iv, rec.ciphertext);

    if (v < rec.baseVersion || (rec.sync === "local" && v > rec.baseVersion)) {
      await enterConflict(rec);
      return;
    }
    if (rec.sync === "local") {
      // v === rec.baseVersion: the server has nothing newer; push the device copy.
      baseVersion = v;
      active = true;
      set({
        status: "saved_device",
        text: await localText(),
        deviceOnly: true,
      });
      await cloudSave();
      return;
    }
    // Synced local copy: take the newer of the two.
    active = true;
    if (latest && v > rec.version) {
      baseVersion = v;
      set({
        status: "saved_cloud",
        text: await cloudText(),
        deviceOnly: false,
      });
    } else {
      baseVersion = Math.max(rec.baseVersion, rec.version);
      set({
        status: "saved_cloud",
        text: await localText(),
        deviceOnly: false,
      });
    }
  }

  async function start() {
    const gen = ++generation;
    const stale = () => gen !== generation;
    clearTimer();
    clearExpiry();
    key = null;
    active = false;
    set({ status: "loading", text: "", conflict: null, deviceOnly: false });
    let info;
    let now: Date;
    let raw: Uint8Array;
    try {
      const r = await store.startDraft(taskSlotId);
      raw = r.key;
      info = r;
      now = await store.serverNow();
      if (stale()) return;
    } catch (e) {
      if (stale()) return;
      if (is(e, "offline")) {
        draftId = null;
        set({ status: "offline_locked", expiresAt: null });
      } else if (is(e, "expired")) {
        await expire();
        try {
          await local.deleteExpired(await store.serverNow());
        } catch {
          // best effort
        }
      } else {
        draftId = null;
        fail();
      }
      return;
    }
    draftId = info.draftId;
    clockOffsetMs = now.getTime() - Date.now();
    set({ expiresAt: new Date(info.expiresAt) });
    if (now.getTime() >= info.expiresAt.getTime()) {
      await expire();
      return;
    }
    try {
      const imported = await importDraftKey(raw);
      if (stale()) return;
      key = imported;
      await local.deleteExpired(now);
      const rec = await local.get(draftId);
      if (stale()) {
        key = null;
        return;
      }
      await enqueue(() => (stale() ? Promise.resolve() : reconcile(rec)));
      if (!stale()) armExpiry();
    } catch (e) {
      if (stale()) return;
      if (is(e, "expired")) await expire();
      else if (is(e, "offline")) {
        key = null;
        active = false;
        set({ status: "offline_locked", text: "", conflict: null });
      } else {
        key = null;
        active = false;
        set({ status: "error", text: "", conflict: null });
      }
    }
  }

  function update(text: string): Promise<void> {
    if (!active || !key) return Promise.resolve();
    // The key at acceptance time: closing the session must not drop an accepted edit.
    const k = key;
    pendingEdits += 1;
    set({ status: "saving_device", text });
    clearTimer();
    return enqueue(async () => {
      try {
        await writeLocal(baseVersion + 1, baseVersion, text, k);
      } catch {
        fail();
        return;
      } finally {
        pendingEdits -= 1;
      }
      if (!key) return; // closed: the device copy is kept and syncs on the next open
      if (state.status === "conflict" && state.conflict) {
        // The device side of the conflict holds the newest text.
        set({ text, conflict: { ...state.conflict, device: text } });
        return;
      }
      set({ status: "saved_device" });
      clearTimer();
      cancelTimer = schedule(() => enqueue(cloudSave), debounceMs);
    });
  }

  function choose(which: "device" | "cloud"): Promise<void> {
    const c = state.conflict;
    if (state.status !== "conflict" || !c || !key) return Promise.resolve();
    const text = which === "device" ? c.device : c.cloud;
    baseVersion = conflictBase;
    active = true;
    set({ status: "saving_device", text, conflict: null });
    return enqueue(async () => {
      if (!key) return;
      try {
        await writeLocal(baseVersion + 1, baseVersion, text);
      } catch {
        fail();
        return;
      }
      set({ status: "saved_device" });
      await cloudSave();
    });
  }

  function close() {
    generation += 1;
    clearTimer();
    clearExpiry();
    key = null;
    active = false;
    set({ text: "", conflict: null });
  }

  return {
    start,
    update,
    choose,
    close,
    get state() {
      return snapshot();
    },
  };
}
