// In-memory DraftStore for demo mode and tests. Mirrors the SQL rules in
// supabase/migrations/20261213000100_drafts.sql.

import { StoreError } from "../data/learningStore";
import type { DraftInfo, DraftStore, DraftVersion } from "./draftStore";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

type Entry = {
  info: DraftInfo;
  key: Uint8Array;
  versions: DraftVersion[];
};

const copy = (b: Uint8Array) => new Uint8Array(b);

export function createMemoryDraftStore(opts: { now?: () => Date } = {}): DraftStore {
  const now = opts.now ?? (() => new Date());
  const bySlot = new Map<string, Entry>();
  const byId = new Map<string, Entry>();

  function access(draftId: string): Entry {
    const e = byId.get(draftId);
    if (!e) throw new StoreError("not_found");
    if (now().getTime() >= e.info.expiresAt.getTime()) throw new StoreError("expired");
    return e;
  }

  const infoCopy = (i: DraftInfo): DraftInfo => ({
    draftId: i.draftId,
    taskSlotId: i.taskSlotId,
    createdAt: new Date(i.createdAt),
    expiresAt: new Date(i.expiresAt),
  });

  return {
    async startDraft(taskSlotId) {
      if (!taskSlotId) throw new StoreError("invalid_input");
      const t = now();
      let e = bySlot.get(taskSlotId);
      if (!e) {
        const key = new Uint8Array(32);
        crypto.getRandomValues(key);
        e = {
          info: {
            draftId: crypto.randomUUID(),
            taskSlotId,
            createdAt: new Date(t),
            expiresAt: new Date(t.getTime() + THIRTY_DAYS_MS),
          },
          key,
          versions: [],
        };
        bySlot.set(taskSlotId, e);
        byId.set(e.info.draftId, e);
      } else if (t.getTime() >= e.info.expiresAt.getTime()) {
        throw new StoreError("expired");
      }
      return { ...infoCopy(e.info), key: copy(e.key) };
    },

    async getKey(draftId) {
      return copy(access(draftId).key);
    },

    async saveVersion(draftId, version, iv, ciphertext) {
      const e = access(draftId);
      if (iv.length !== 12 || ciphertext.length < 16 || ciphertext.length > 65536) {
        throw new StoreError("invalid_input");
      }
      if (version !== e.versions.length + 1) throw new StoreError("version_conflict");
      const savedAt = now();
      e.versions.push({ version, iv: copy(iv), ciphertext: copy(ciphertext), savedAt: new Date(savedAt) });
      return { savedAt: new Date(savedAt) };
    },

    async getLatest(draftId) {
      const e = access(draftId);
      const v = e.versions[e.versions.length - 1];
      if (!v) return null;
      return { version: v.version, iv: copy(v.iv), ciphertext: copy(v.ciphertext), savedAt: new Date(v.savedAt) };
    },

    async listDrafts() {
      const t = now().getTime();
      return [...byId.values()]
        .filter((e) => t < e.info.expiresAt.getTime())
        .map((e) => ({
          ...infoCopy(e.info),
          latestVersion: e.versions.length > 0 ? e.versions.length : null,
        }));
    },

    async serverNow() {
      return new Date(now());
    },
  };
}
