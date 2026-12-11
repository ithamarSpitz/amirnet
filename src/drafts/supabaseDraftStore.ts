// DraftStore over the S06-T1 SQL functions. Bytes travel as base64 text.

import { StoreError } from "../data/learningStore";
import { mapError, type DbClient } from "../data/supabaseStore";
import type { DraftInfo, DraftStore, DraftVersion } from "./draftStore";

type Row = Record<string, unknown>;

export function bytesToBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]!);
  return btoa(s);
}

export function base64ToBytes(v: unknown): Uint8Array {
  if (typeof v !== "string") throw new StoreError("unknown", "bad base64");
  let s: string;
  try {
    s = atob(v.replace(/\s+/g, ""));
  } catch {
    throw new StoreError("unknown", "bad base64");
  }
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function toDate(v: unknown): Date {
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new StoreError("unknown", "bad timestamp");
  return d;
}

function firstRow(data: unknown): Row {
  const r = Array.isArray(data) ? data[0] : data;
  if (typeof r !== "object" || r === null) throw new StoreError("unknown", "unexpected response");
  return r as Row;
}

function rows(data: unknown): Row[] {
  if (data === null || data === undefined) return [];
  const arr = Array.isArray(data) ? data : [data];
  return arr.map((r) => {
    if (typeof r !== "object" || r === null) throw new StoreError("unknown", "unexpected response");
    return r as Row;
  });
}

function toInfo(r: Row): DraftInfo {
  if (typeof r.draft_id !== "string" || typeof r.task_slot_id !== "string") {
    throw new StoreError("unknown", "unexpected response");
  }
  return {
    draftId: r.draft_id,
    taskSlotId: r.task_slot_id,
    createdAt: toDate(r.created_at),
    expiresAt: toDate(r.expires_at),
  };
}

export function createSupabaseDraftStore(client: DbClient): DraftStore {
  async function rpc<T>(fn: string, args: Record<string, unknown> | undefined, map: (d: unknown) => T): Promise<T> {
    let res;
    try {
      res = await client.rpc(fn, args);
    } catch (e) {
      throw mapError(e);
    }
    if (res.error) throw mapError(res.error);
    try {
      return map(res.data);
    } catch (e) {
      throw mapError(e);
    }
  }

  return {
    startDraft: (taskSlotId) =>
      rpc("start_draft", { p_task_slot_id: taskSlotId }, (d) => {
        const r = firstRow(d);
        if (typeof r.draft_id !== "string") throw new StoreError("unknown", "unexpected response");
        return {
          draftId: r.draft_id,
          taskSlotId,
          createdAt: toDate(r.created_at),
          expiresAt: toDate(r.expires_at),
          key: base64ToBytes(r.key_b64),
        };
      }),

    getKey: (draftId) => rpc("get_draft_key", { p_draft_id: draftId }, base64ToBytes),

    saveVersion: (draftId, version, iv, ciphertext) =>
      rpc(
        "save_draft_version",
        {
          p_draft_id: draftId,
          p_version: version,
          p_iv_b64: bytesToBase64(iv),
          p_ciphertext_b64: bytesToBase64(ciphertext),
        },
        (d) => ({ savedAt: toDate(Array.isArray(d) ? d[0] : d) }),
      ),

    getLatest: (draftId) =>
      rpc("get_draft", { p_draft_id: draftId }, (d): DraftVersion | null => {
        const list = rows(d);
        const r = list[0];
        if (!r) return null;
        if (typeof r.version !== "number") throw new StoreError("unknown", "unexpected response");
        return {
          version: r.version,
          iv: base64ToBytes(r.iv_b64),
          ciphertext: base64ToBytes(r.ciphertext_b64),
          savedAt: toDate(r.saved_at),
        };
      }),

    listDrafts: () =>
      rpc("list_drafts", undefined, (d) =>
        rows(d).map((r) => ({
          ...toInfo(r),
          latestVersion: typeof r.latest_version === "number" ? r.latest_version : null,
        })),
      ),

    serverNow: () => rpc("server_now", undefined, (d) => toDate(Array.isArray(d) ? d[0] : d)),
  };
}
