// Pure game items built at run time from sense data. Deterministic: every shuffle is seeded,
// and the item carries its display order so the UI never shuffles again. Game items are a
// separate type and never join the Exercise union.
import { blankSentence, type ClozeSense } from "../learning/generatedItems";
import { shuffledOrder } from "./shuffle";

export type GamePos = "noun" | "verb" | "adjective" | "adverb";
const CLASSES: readonly string[] = ["noun", "verb", "adjective", "adverb"];

type GameBase = {
  id: string;
  version: 1;
  familyId: string;
  senseIds: string[];
  evidenceType: "comprehension";
};

export type MemoryItem = GameBase & {
  mechanic: "memory";
  skill: "vocabulary";
  pairs: { senseId: string; english: string; hebrew: string }[];
  cards: { senseId: string; side: "en" | "he" }[];
};

export type SortItem = GameBase & {
  mechanic: "sort";
  skill: "grammar";
  words: { senseId: string; english: string; pos: GamePos; sentence: string }[];
  bins: GamePos[];
};

export type OrderItem = GameBase & {
  mechanic: "order";
  skill: "grammar";
  answer: string[];
  fixedFirst: string;
  fixedLast: string;
  tokens: string[];
};

export type TilesItem = GameBase & {
  mechanic: "tiles";
  skill: "vocabulary";
  lemma: string;
  letters: string[];
  cue: { gloss: string; pos: string };
};

export type GameItem = MemoryItem | SortItem | OrderItem | TilesItem;

export type GameResult =
  | { mechanic: "memory"; mismatches: number }
  | { mechanic: "sort"; placements: Record<string, string> }
  | { mechanic: "order"; tokens: string[] }
  | { mechanic: "tiles"; letters: string[] };

function base(mechanic: GameItem["mechanic"], senseIds: string[]): GameBase {
  return {
    id: `gen:game:${mechanic}:${senseIds.join("+")}`,
    version: 1,
    familyId: `${senseIds[0] ?? "none"}-gen-game`,
    senseIds,
    evidenceType: "comprehension",
  };
}

function seeded<T>(items: T[], seed: string): T[] {
  return shuffledOrder(items.length, seed).map((i) => items[i] as T);
}

/** A seeded order that differs from the original whenever two distinct values exist. */
function seededDiffering(items: string[], seed: string): string[] {
  if (new Set(items).size < 2) return [...items];
  const same = (a: string[]) => a.every((v, i) => v === items[i]);
  for (let i = 0; i < 30; i++) {
    const out = seeded(items, i === 0 ? seed : `${seed}|${i}`);
    if (!same(out)) return out;
  }
  // Deterministic fallback: swap the first two positions holding different values.
  const out = [...items];
  const a = out.findIndex((v, i) => i + 1 < out.length && v !== out[i + 1]);
  [out[a], out[a + 1]] = [out[a + 1] as string, out[a] as string];
  return out;
}

/** First sense per lemma and per gloss (case-insensitive); blank glosses and lemmas skipped. */
function usable(senses: ClozeSense[]): ClozeSense[] {
  const lemmas = new Set<string>();
  const glosses = new Set<string>();
  const out: ClozeSense[] = [];
  for (const s of senses) {
    const l = s.lemma.trim().toLowerCase();
    const g = s.gloss.trim().toLowerCase();
    if (l === "" || g === "" || lemmas.has(l) || glosses.has(g)) continue;
    lemmas.add(l);
    glosses.add(g);
    out.push(s);
  }
  return out;
}

export function genMemory(senses: ClozeSense[], seed: string): MemoryItem | null {
  const picked = usable(senses).slice(0, 6);
  if (picked.length < 4) return null;
  const cards = picked.flatMap((s) => [
    { senseId: s.id, side: "en" as const },
    { senseId: s.id, side: "he" as const },
  ]);
  return {
    ...base("memory", picked.map((s) => s.id)),
    mechanic: "memory",
    skill: "vocabulary",
    pairs: picked.map((s) => ({ senseId: s.id, english: s.lemma, hebrew: s.gloss })),
    cards: seeded(cards, seed),
  };
}

export function genSort(senses: ClozeSense[], seed: string): SortItem | null {
  const posOf = new Map<string, Set<string>>();
  for (const s of senses) {
    const k = s.lemma.trim().toLowerCase();
    const set = posOf.get(k) ?? new Set<string>();
    set.add(s.pos);
    posOf.set(k, set);
  }
  const unambiguous = senses.filter((s) => (posOf.get(s.lemma.trim().toLowerCase())?.size ?? 0) === 1);
  const picked = usable(unambiguous)
    .filter((s) => CLASSES.includes(s.pos) && blankSentence(s.example, s.lemma) !== null)
    .slice(0, 8);
  if (picked.length < 6) return null;
  const bins = CLASSES.filter((c) => picked.some((s) => s.pos === c)) as GamePos[];
  if (bins.length < 2) return null;
  const words = picked.map((s) => ({
    senseId: s.id,
    english: s.lemma,
    pos: s.pos as GamePos,
    sentence: s.example,
  }));
  return {
    ...base("sort", picked.map((s) => s.id)),
    mechanic: "sort",
    skill: "grammar",
    words: seeded(words, seed),
    bins,
  };
}

export function genOrder(sense: ClozeSense, seed: string): OrderItem | null {
  if (usable([sense]).length === 0) return null;
  if (sense.example.includes(",")) return null;
  const answer = sense.example.split(" ").filter((w) => w !== "");
  if (answer.length < 6 || answer.length > 12) return null;
  const middle = answer.slice(1, -1);
  // The sentence of a rule example (`rx.<ruleId>.<n>`) is evidence for the rule.
  const ruleId = /^rx\.(.+)\.\d+$/.exec(sense.id)?.[1];
  const made = base("order", [sense.id]);
  return {
    ...made,
    ...(ruleId ? { senseIds: [`rule:${ruleId}`], familyId: `rule:${ruleId}-gen-game` } : {}),
    mechanic: "order",
    skill: "grammar",
    answer,
    fixedFirst: answer[0] as string,
    fixedLast: answer[answer.length - 1] as string,
    tokens: seededDiffering(middle, seed),
  };
}

export function genTiles(sense: ClozeSense, seed: string): TilesItem | null {
  if (usable([sense]).length === 0) return null;
  const lemma = sense.lemma.trim();
  if (/\s/.test(lemma)) return null;
  const letters = [...lemma];
  return {
    ...base("tiles", [sense.id]),
    mechanic: "tiles",
    skill: "vocabulary",
    lemma,
    letters: seededDiffering(letters, seed),
    cue: { gloss: sense.gloss, pos: sense.pos },
  };
}

/** Grade the first check of a game. A result of another mechanic is incorrect. */
export function gradeGame(item: GameItem, result: GameResult): "correct" | "incorrect" {
  if (result.mechanic !== item.mechanic) return "incorrect";
  let ok = false;
  switch (item.mechanic) {
    case "memory":
      ok = result.mechanic === "memory" && result.mismatches <= item.pairs.length;
      break;
    case "sort":
      ok =
        result.mechanic === "sort" &&
        item.words.every((w) => result.placements[w.senseId] === w.pos);
      break;
    case "order": {
      if (result.mechanic !== "order") break;
      const full = [item.fixedFirst, ...result.tokens, item.fixedLast];
      ok = full.length === item.answer.length && full.every((w, i) => w === item.answer[i]);
      break;
    }
    case "tiles":
      ok = result.mechanic === "tiles" && result.letters.join("") === item.lemma;
      break;
  }
  return ok ? "correct" : "incorrect";
}
