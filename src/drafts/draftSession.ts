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
  let localChain: Promise<unknown> = Promise.resolve();
  let cloudChain: Promise<unknown> = Promise.resolve();
  // Bumped by start() and close(): an older start() must not revive a closed session.
  let generation = 0;
  // Edits accepted by update() whose device write has not finished yet.
  let pendingEdits = 0;
  let latestEdit = 0;
  let currentContentHash: string | null = null;
  let latestOwnedRecord: LocalDraft | null = null;
  let expired = false;
  const writerId = crypto.randomUUID();
  let removeResumeChecks: (() => void) | null = null;
  let resumeSnapshot: DraftSessionState | null = null;
  let validityCheck: Promise<void> | null = null;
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

  function enqueueLocal<T>(fn: () => Promise<T>): Promise<T> {
    const p = localChain.then(fn);
    localChain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  function enqueueCloud<T>(fn: () => Promise<T>): Promise<T> {
    const p = cloudChain.then(fn);
    cloudChain = p.then(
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
      void expire();
      return;
    }
    cancelExpiry = schedule(armExpiry, Math.min(left, EXPIRY_CHECK_MAX_MS));
  }

  async function expire() {
    if (expired && state.status === "expired") return;
    const id = draftId;
    expired = true;
    generation += 1;
    clearTimer();
    clearExpiry();
    removeResumeChecks?.();
    removeResumeChecks = null;
    resumeSnapshot = null;
    key = null;
    currentContentHash = null;
    latestOwnedRecord = null;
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
  ): Promise<LocalDraft | undefined> {
    const enc = await encryptDraft(k, draftId!, version, text);
    if (expired) return undefined;
    const envelope = new Uint8Array(enc.iv.length + enc.ciphertext.length);
    envelope.set(enc.iv);
    envelope.set(enc.ciphertext, enc.iv.length);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", envelope));
    if (expired) return undefined;
    const rec: LocalDraft = {
      draftId: draftId!,
      writerId,
      contentHash: Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(""),
      version,
      baseVersion: base,
      iv: enc.iv,
      ciphertext: enc.ciphertext,
      expiresAt: state.expiresAt!.toISOString(),
      savedAt: new Date().toISOString(),
      sync: "local",
    };
    await local.put(rec);
    return rec;
  }

  async function enterConflict(rec: LocalDraft, gen: number) {
    const stale = () => gen !== generation || expired || !key;
    const latest = await store.getLatest(draftId!);
    if (stale()) return;
    const device = await decryptDraft(
      key!,
      draftId!,
      rec.version,
      rec.iv,
      rec.ciphertext,
    );
    if (stale()) return;
    const cloud = latest
      ? await decryptDraft(
          key!,
          draftId!,
          latest.version,
          latest.iv,
          latest.ciphertext,
        )
      : "";
    if (stale()) return;
    conflictBase = latest?.version ?? 0;
    clearTimer();
    active = false;
    set({ status: "conflict", text: device, conflict: { device, cloud } });
  }

  /** Sends only ciphertext produced by this session. */
  async function cloudSave(
    rec: LocalDraft,
    edit: number,
    gen: number,
  ) {
    const stale = () => gen !== generation || expired || !key;
    if (
      !key ||
      !draftId ||
      state.status === "conflict" ||
      state.status === "expired"
    )
      return;
    try {
      if (rec.writerId !== writerId || edit !== latestEdit) return;
      if (rec.version <= baseVersion) {
        const currentText = state.text;
        const rebased = await enqueueLocal(() =>
          writeLocal(baseVersion + 1, baseVersion, currentText),
        );
        if (!rebased || stale() || edit !== latestEdit) return;
        rec = rebased;
        currentContentHash = rec.contentHash;
        latestOwnedRecord = rec;
      }
      try {
        await store.saveVersion(draftId, rec.version, rec.iv, rec.ciphertext);
        if (stale()) return;
      } catch (e) {
        if (stale()) return;
        if (is(e, "offline")) {
          set({ status: "saved_device", deviceOnly: true });
          return;
        }
        if (is(e, "version_conflict")) {
          if (edit !== latestEdit) {
            await localChain;
            if (stale()) return;
          }
          await enterConflict(
            edit === latestEdit ? rec : (latestOwnedRecord ?? rec),
            gen,
          );
          return;
        }
        throw e;
      }
      baseVersion = rec.version;
      await local.markCloudIfMatch(draftId, rec);
      if (stale()) return;
      const acknowledgedCurrent =
        edit === latestEdit && currentContentHash === rec.contentHash;
      if (acknowledgedCurrent && pendingEdits === 0) {
        set({ status: "saved_cloud", deviceOnly: false });
      } else if (state.status === "saved_cloud" || !acknowledgedCurrent) {
        set({ status: "saved_device" });
      }
    } catch (e) {
      if (stale()) return;
      if (is(e, "expired")) await expire();
      else if (is(e, "offline"))
        set({ status: "saved_device", deviceOnly: true });
      else fail();
    }
  }

  async function reconcile(rec: LocalDraft | undefined, gen: number) {
    const stale = () => gen !== generation || expired;
    const id = draftId!;
    const latest = await store.getLatest(id);
    if (stale()) return;
    const v = latest?.version ?? 0;
    const cloudText = async () =>
      latest
        ? decryptDraft(key!, id, latest.version, latest.iv, latest.ciphertext)
        : "";

    if (!rec) {
      baseVersion = v;
      active = true;
      if (latest) {
        const text = await cloudText();
        if (stale()) return;
        set({ status: "saved_cloud", text });
      }
      else set({ status: "ready" });
      return;
    }
    const localText = () =>
      decryptDraft(key!, id, rec.version, rec.iv, rec.ciphertext);

    if (v < rec.baseVersion || (rec.sync === "local" && v > rec.baseVersion)) {
      await enterConflict(rec, gen);
      return;
    }
    if (rec.sync === "local") {
      // v === rec.baseVersion: the server has nothing newer; push the device copy.
      baseVersion = v;
      active = true;
      const text = await localText();
      if (stale()) return;
      set({
        status: "saved_device",
        text,
        deviceOnly: true,
      });
      const owned = await writeLocal(rec.version, rec.baseVersion, text);
      if (stale() || !owned) return;
      latestEdit += 1;
      currentContentHash = owned.contentHash;
      latestOwnedRecord = owned;
      await cloudSave(owned, latestEdit, gen);
      return;
    }
    // Synced local copy: take the newer of the two.
    active = true;
    if (latest && v > rec.version) {
      baseVersion = v;
      const text = await cloudText();
      if (stale()) return;
      set({
        status: "saved_cloud",
        text,
        deviceOnly: false,
      });
    } else {
      baseVersion = Math.max(rec.baseVersion, rec.version);
      const text = await localText();
      if (stale()) return;
      set({
        status: "saved_cloud",
        text,
        deviceOnly: false,
      });
    }
  }

  async function start() {
    const gen = ++generation;
    const stale = () => gen !== generation;
    clearTimer();
    clearExpiry();
    removeResumeChecks?.();
    removeResumeChecks = null;
    expired = false;
    currentContentHash = null;
    latestOwnedRecord = null;
    key = null;
    active = false;
    set({ status: "loading", text: "", conflict: null, deviceOnly: false });
    let info;
    let now: Date;
    let raw: Uint8Array;
    try {
      const r = await store.startDraft(taskSlotId);
      if (stale()) return;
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
      if (stale()) return;
      const rec = await local.get(draftId);
      if (stale()) {
        key = null;
        return;
      }
      await reconcile(rec, gen);
      if (!stale()) {
        armExpiry();
        installResumeChecks();
      }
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
    const gen = generation;
    const edit = ++latestEdit;
    pendingEdits += 1;
    set({ status: "saving_device", text });
    clearTimer();
    return enqueueLocal(async () => {
      let rec: LocalDraft | undefined;
      try {
        rec = await writeLocal(baseVersion + 1, baseVersion, text, k);
      } catch {
        if (gen === generation && !expired) fail();
        return;
      } finally {
        pendingEdits -= 1;
      }
      // The accepted edit remains on the device, but an old generation must not alter UI.
      if (!rec || !key || gen !== generation || expired) return;
      if (edit === latestEdit) {
        currentContentHash = rec.contentHash;
        latestOwnedRecord = rec;
      }
      if (state.status === "conflict" && state.conflict) {
        // The device side of the conflict holds the newest text.
        set({ text, conflict: { ...state.conflict, device: text } });
        return;
      }
      set({ status: "saved_device" });
      clearTimer();
      cancelTimer = schedule(
        () => enqueueCloud(() => cloudSave(rec!, edit, gen)),
        debounceMs,
      );
    });
  }

  function choose(which: "device" | "cloud"): Promise<void> {
    const c = state.conflict;
    if (state.status !== "conflict" || !c || !key) return Promise.resolve();
    const text = which === "device" ? c.device : c.cloud;
    baseVersion = conflictBase;
    active = true;
    set({ status: "saving_device", text, conflict: null });
    const edit = ++latestEdit;
    const gen = generation;
    return enqueueLocal(async () => {
      if (!key) return;
      try {
        const rec = await writeLocal(baseVersion + 1, baseVersion, text);
        if (!rec) return;
        if (gen !== generation || !key || expired) return;
        currentContentHash = rec.contentHash;
        latestOwnedRecord = rec;
        set({ status: "saved_device" });
        await enqueueCloud(() => cloudSave(rec, edit, gen));
      } catch {
        if (gen === generation && !expired) fail();
        return;
      }
    });
  }

  function installResumeChecks() {
    removeResumeChecks?.();
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const hide = () => {
      if (document.visibilityState !== "hidden" || !key || resumeSnapshot) return;
      resumeSnapshot = snapshot();
      active = false;
      set({ text: "", conflict: null });
    };
    const verify = () => {
      if (document.visibilityState === "hidden" || !key || validityCheck) return;
      if (!resumeSnapshot) {
        resumeSnapshot = snapshot();
        active = false;
        set({ text: "", conflict: null });
      }
      const gen = generation;
      validityCheck = (async () => {
        try {
          const now = await store.serverNow();
          if (gen !== generation) return;
          if (!state.expiresAt || now.getTime() >= state.expiresAt.getTime()) {
            await expire();
            return;
          }
          clockOffsetMs = now.getTime() - Date.now();
          const restore = resumeSnapshot;
          resumeSnapshot = null;
          if (restore) {
            state = restore;
            active = restore.status !== "conflict" && restore.status !== "expired";
            opts.onChange?.(snapshot());
          }
          armExpiry();
        } catch {
          if (gen !== generation) return;
          key = null;
          active = false;
          resumeSnapshot = null;
          set({ status: "offline_locked", text: "", conflict: null });
        } finally {
          validityCheck = null;
        }
      })();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") hide();
      else verify();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", verify);
    removeResumeChecks = () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", verify);
    };
  }

  function close() {
    generation += 1;
    clearTimer();
    clearExpiry();
    removeResumeChecks?.();
    removeResumeChecks = null;
    resumeSnapshot = null;
    key = null;
    currentContentHash = null;
    latestOwnedRecord = null;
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
