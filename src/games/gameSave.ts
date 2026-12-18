// Save and resume of the game in progress. One localStorage key per player (`saveKey`); the
// value holds the local day, the item id, the mechanic, the try number and the mechanic's
// state. Only ids, letters of the target word, token indices and counters are stored; no free
// text. Broken, other-day and other-item saves are ignored and removed. Storage that fails
// falls back to memory and never throws to the UI.
import { localDay } from "../core/time.ts";
import type { GameItem, GameResult } from "./gameItems.ts";

export type TryNo = 1 | 2;

/** What every mechanic component receives from GamePlayer. */
export type MechanicProps<I extends GameItem, S> = {
  item: I;
  /** A validated saved state to resume from, or null. */
  initial: S | null;
  tryNo: TryNo;
  /** The first check's result, on the second try (what to keep and what to return). */
  retryFrom: GameResult | null;
  /** Saving or showing feedback: nothing can be changed. */
  locked: boolean;
  /** Show the correct answer. */
  revealed: boolean;
  onState(state: S): void;
  onCheck(result: GameResult): void;
};

export type SavedGame = {
  v: 1;
  day: string;
  itemId: string;
  mechanic: GameItem["mechanic"];
  tryNo: TryNo;
  state: unknown;
};

const PREFIX = "amirnet.game.";
const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function fullKey(saveKey: string): string {
  return `${PREFIX}${saveKey}`;
}

function rawGet(key: string): string | null {
  const mem = memory.get(key);
  if (mem !== undefined) return mem;
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function rawSet(key: string, value: string): void {
  try {
    const s = storage();
    if (s) {
      s.setItem(key, value);
      memory.delete(key);
      return;
    }
  } catch {
    // fall through to memory
  }
  memory.set(key, value);
}

function rawRemove(key: string): void {
  memory.delete(key);
  try {
    storage()?.removeItem(key);
  } catch {
    // ignore
  }
}

export function removeGameSave(saveKey: string): void {
  rawRemove(fullKey(saveKey));
}

export function writeGameSave(saveKey: string, item: GameItem, tryNo: TryNo, state: unknown): void {
  const save: SavedGame = {
    v: 1,
    day: localDay(new Date()),
    itemId: item.id,
    mechanic: item.mechanic,
    tryNo,
    state,
  };
  try {
    rawSet(fullKey(saveKey), JSON.stringify(save));
  } catch {
    // ignore: the game continues without a save
  }
}

/** The save for this item, or null; any save that is not usable is removed. */
export function readGameSave(saveKey: string, item: GameItem): SavedGame | null {
  const key = fullKey(saveKey);
  const raw = rawGet(key);
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v === "object" && v !== null) {
      const s = v as Record<string, unknown>;
      if (
        s.v === 1 &&
        s.day === localDay(new Date()) &&
        s.itemId === item.id &&
        s.mechanic === item.mechanic &&
        (s.tryNo === 1 || s.tryNo === 2) &&
        typeof s.state === "object" &&
        s.state !== null
      ) {
        return v as SavedGame;
      }
    }
  } catch {
    // broken: removed below
  }
  rawRemove(key);
  return null;
}

/** Sign-out: no other account on this browser may inherit a game in progress. */
export function clearGameSaves(): void {
  const keys = new Set<string>(memory.keys());
  try {
    const s = storage();
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k !== null) keys.add(k);
      }
    }
  } catch {
    // ignore
  }
  for (const k of keys) if (k.startsWith(PREFIX)) rawRemove(k);
}

export function isIndexList(v: unknown, max: number): v is number[] {
  return (
    Array.isArray(v) &&
    v.length <= max &&
    new Set(v).size === v.length &&
    v.every((n) => Number.isInteger(n) && n >= 0 && n < max)
  );
}
