// The sentences a learner has been shown during one learning day (keyed by plan id): the
// prompts and passages of exercises played in the day's tasks, and the example sentence of
// every Dictionary entry displayed while the day is current. The end-of-day assessment
// reads them so its fresh questions never reuse a sentence. Broken or missing storage
// falls back to memory and never throws to the UI.

import type { Exercise } from "../content/exercise";

const PREFIX = "amirnet.shown.";
const MAX_ENTRIES = 600;

const memory = new Map<string, string[]>();

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function key(planId: string): string {
  return `${PREFIX}${planId}`;
}

function parse(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Every sentence recorded for the learning day. */
export function listShown(planId: string): string[] {
  const fromMemory = memory.get(key(planId)) ?? [];
  let stored: string[] = [];
  try {
    stored = parse(storage()?.getItem(key(planId)) ?? null);
  } catch {
    // no storage
  }
  return [...new Set([...stored, ...fromMemory])];
}

/** Add sentences to the learning day's record. */
export function recordShown(planId: string, texts: string[]): void {
  const fresh = texts.map((x) => x.trim()).filter((x) => x !== "");
  if (planId === "" || fresh.length === 0) return;
  const next = [...new Set([...listShown(planId), ...fresh])].slice(-MAX_ENTRIES);
  try {
    const s = storage();
    if (s) {
      s.setItem(key(planId), JSON.stringify(next));
      memory.delete(key(planId));
      return;
    }
  } catch {
    // fall through to memory
  }
  memory.set(key(planId), next);
}

/** The sentences an exercise displays: its prompt, passage and, for choices, every option. */
export function exerciseTexts(ex: Exercise): string[] {
  const texts: string[] = [];
  if (ex.kind === "typed" || ex.kind === "choice") texts.push(ex.prompt);
  if (ex.kind === "choice" && ex.passage !== null) texts.push(ex.passage);
  if (ex.kind === "choice") texts.push(...ex.options);
  return texts;
}

/** Sign-out: no other account on this browser may inherit what was shown. */
export function clearShown(): void {
  memory.clear();
  try {
    const s = storage();
    if (!s) return;
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k !== null && k.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) s.removeItem(k);
  } catch {
    // ignore
  }
}

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9֐-׿]+/g, " ")
    .trim();
}

const GAP = "zzgapzz";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The text with every blank (`___`) and every whole-word occurrence of the lemma turned
 * into one gap token, then normalised: a sentence and its blanked rendition become equal.
 */
function skeleton(text: string, lemma: string): string {
  const word = new RegExp(`(^|[^A-Za-z])${escapeRegExp(lemma)}(?![A-Za-z])`, "gi");
  const gapped = text.replace(/_{2,}/g, ` ${GAP} `).replace(word, (_m, pre: string) => `${pre} ${GAP} `);
  return normalise(gapped);
}

/** Minimum words of a shown text with a gap that, found inside a candidate, mark it as shown. */
const MIN_REVERSE_WORDS = 4;

/**
 * Whether the sentence appears in any shown text (case and punctuation ignored). With the
 * target lemma, a blanked rendition counts too: "We had a ___ evening." was shown means
 * "We had a lovely evening." was shown, and the other way round (a shown sentence with the
 * word, or its blank, inside a candidate that adds hints around it).
 */
export function wasShown(sentence: string, shown: string[], lemma?: string): boolean {
  const s = normalise(sentence);
  if (s === "") return false;
  if (shown.some((x) => normalise(x).includes(s))) return true;
  if (lemma === undefined || lemma.trim() === "") return false;
  const sk = skeleton(sentence, lemma.trim());
  const gap = new RegExp(`(^| )${GAP}( |$)`);
  return shown.some((x) => {
    const xk = skeleton(x, lemma.trim());
    if (` ${xk} `.includes(` ${sk} `)) return true;
    return gap.test(xk) && xk.split(" ").length >= MIN_REVERSE_WORDS && ` ${sk} `.includes(` ${xk} `);
  });
}
