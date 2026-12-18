import { normalizeAnswer } from "../core/grading";

export const SPELLING_CATEGORIES = [
  "double_missing",
  "double_extra",
  "ie_ei",
  "vowel",
  "silent_letter",
  "ending_suffix",
  "consonant_sound",
  "phonetic",
  "transposition",
  "keyboard_slip",
  "other",
] as const;

export type SpellingCategory = (typeof SPELLING_CATEGORIES)[number];

/** The first eight categories; transposition, keyboard_slip and other are never patterns. */
export const PATTERN_CATEGORIES: readonly SpellingCategory[] = SPELLING_CATEGORIES.slice(0, 8);

export type SpellingDiagnosis =
  | { kind: "unrelated" }
  | { kind: "spelling"; categories: SpellingCategory[]; typo: boolean };

// ---------------------------------------------------------------------------
// Context tables
// ---------------------------------------------------------------------------

const SUFFIX_SETS: readonly (readonly string[])[] = [
  ["tion", "sion", "ssion", "cian"],
  ["able", "ible"],
  ["ance", "ence"],
  ["ant", "ent"],
  ["er", "or", "ar"],
  ["ful", "full"],
  ["ly", "ley", "lly"],
  ["ary", "ery", "ory"],
  ["ous", "us"],
  ["ise", "ize"],
  ["ment", "mant"],
];

const CONSONANT_GROUPS: readonly (readonly string[])[] = [
  ["c", "k", "ck"],
  ["c", "s"],
  ["s", "z"],
  ["ph", "f"],
  ["gh", "f"],
  ["g", "j"],
  ["dge", "ge", "j"],
  ["ch", "tch"],
  ["x", "ks"],
  ["qu", "kw"],
];

const CONSONANT_PAIRS: readonly (readonly [string, string])[] = CONSONANT_GROUPS.flatMap((g) =>
  g.flatMap((a) => g.filter((b) => b !== a).map((b): [string, string] => [a, b])),
);

interface SilentContext {
  /** Letters of the context; "C" stands for any consonant. */
  ctx: string;
  at: "start" | "end" | "any";
  /** Offsets inside ctx of the letters that are silent. */
  silent: number[];
  /** Whether the silent letter can also be wrongly added. */
  add: boolean;
  minLen?: number;
}

const SILENT_CONTEXTS: readonly SilentContext[] = [
  { ctx: "kn", at: "start", silent: [0], add: true },
  { ctx: "wr", at: "start", silent: [0], add: true },
  { ctx: "gn", at: "start", silent: [0], add: true },
  { ctx: "ps", at: "start", silent: [0], add: true },
  { ctx: "wh", at: "start", silent: [1], add: true },
  { ctx: "mb", at: "end", silent: [1], add: true },
  { ctx: "mn", at: "end", silent: [1], add: true },
  { ctx: "igh", at: "any", silent: [1, 2], add: false },
  { ctx: "ugh", at: "any", silent: [1, 2], add: false },
  { ctx: "bt", at: "any", silent: [0], add: false },
  { ctx: "stle", at: "any", silent: [1], add: false },
  { ctx: "Ce", at: "end", silent: [1], add: true, minLen: 3 },
  { ctx: "hour", at: "start", silent: [0], add: true },
  { ctx: "honest", at: "start", silent: [0], add: true },
  { ctx: "honor", at: "start", silent: [0], add: true },
  { ctx: "honour", at: "start", silent: [0], add: true },
  { ctx: "heir", at: "start", silent: [0], add: true },
];

const QWERTY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

function buildNeighbours(): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const add = (a: string | undefined, b: string | undefined) => {
    if (!a || !b) return;
    if (!map.has(a)) map.set(a, new Set());
    if (!map.has(b)) map.set(b, new Set());
    map.get(a)!.add(b);
    map.get(b)!.add(a);
  };
  QWERTY_ROWS.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      add(row[c], row[c + 1]);
      const below = QWERTY_ROWS[r + 1];
      if (below) {
        add(row[c], below[c - 1]);
        add(row[c], below[c]);
      }
    }
  });
  return map;
}

const NEIGHBOURS = buildNeighbours();

const isVowel = (ch: string | undefined): boolean => ch !== undefined && /^[aeiouy]$/.test(ch);
const isConsonant = (ch: string | undefined): boolean =>
  ch !== undefined && /^[a-z]$/.test(ch) && !isVowel(ch);
const isNeighbour = (a: string | undefined, b: string | undefined): boolean =>
  a !== undefined && b !== undefined && (NEIGHBOURS.get(a)?.has(b) ?? false);

function ctxMatchesAt(word: string, ctx: string, p: number): boolean {
  if (p < 0 || p + ctx.length > word.length) return false;
  for (let k = 0; k < ctx.length; k++) {
    const w = word[p + k];
    if (ctx[k] === "C" ? !isConsonant(w) : w !== ctx[k]) return false;
  }
  return true;
}

function ctxPositions(word: string, entry: { ctx: string; at: "start" | "end" | "any" }): number[] {
  const out: number[] = [];
  const len = entry.ctx.length;
  if (entry.at === "start") {
    if (ctxMatchesAt(word, entry.ctx, 0)) out.push(0);
  } else if (entry.at === "end") {
    const p = word.length - len;
    if (ctxMatchesAt(word, entry.ctx, p)) out.push(p);
  } else {
    for (let p = 0; p + len <= word.length; p++) {
      if (ctxMatchesAt(word, entry.ctx, p)) out.push(p);
    }
  }
  return out;
}

/** Indexes of letters in `word` that are silent (and so can be left out). */
function silentDeletionSites(word: string): Set<number> {
  const out = new Set<number>();
  for (const e of SILENT_CONTEXTS) {
    if (e.minLen !== undefined && word.length < e.minLen) continue;
    for (const p of ctxPositions(word, e)) for (const s of e.silent) out.add(p + s);
  }
  return out;
}

/** Sites "index:letter" where a silent letter could be wrongly added to `word`. */
function silentAdditionSites(word: string): Set<string> {
  const out = new Set<string>();
  for (const e of SILENT_CONTEXTS) {
    if (!e.add) continue;
    if (e.minLen !== undefined && word.length < e.minLen) continue;
    for (const s of e.silent) {
      const letter = e.ctx[s]!;
      if (letter === "C") continue;
      const reduced = e.ctx.slice(0, s) + e.ctx.slice(s + 1);
      for (const q of ctxPositions(word, { ctx: reduced, at: e.at })) out.add(`${q + s}:${letter}`);
    }
  }
  return out;
}

interface SuffixMatch {
  from: string;
  to: string;
}

function findSuffixSwap(target: string, given: string): SuffixMatch | null {
  for (const set of SUFFIX_SETS) {
    for (const s1 of set) {
      if (!target.endsWith(s1) || target.length <= s1.length) continue;
      const stem = target.slice(0, target.length - s1.length);
      for (const s2 of set) {
        if (s2 === s1 || !given.endsWith(s2)) continue;
        if (given.slice(0, given.length - s2.length) === stem) return { from: s1, to: s2 };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Alignment
// ---------------------------------------------------------------------------

type Step = "match" | "sub" | "ins" | "del" | "trans";

function damerauMatrix(a: string, b: string): number[][] {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d.push(new Array<number>(b.length + 1).fill(0));
    d[i]![0] = i;
  }
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = v;
    }
  }
  return d;
}

const MAX_ALIGNMENTS = 256;

/** All minimum-cost alignments (capped), preferred ones first. */
function alignSteps(t: string, g: string, d: number[][]): Step[][] {
  const out: Step[][] = [];
  const walk = (i: number, j: number, acc: Step[]): void => {
    if (out.length >= MAX_ALIGNMENTS) return;
    if (i === 0 && j === 0) {
      out.push([...acc].reverse());
      return;
    }
    const cur = d[i]![j]!;
    if (i > 0 && j > 0 && t[i - 1] === g[j - 1] && d[i - 1]![j - 1] === cur) {
      acc.push("match");
      walk(i - 1, j - 1, acc);
      acc.pop();
      return;
    }
    if (
      i > 1 &&
      j > 1 &&
      t[i - 1] === g[j - 2] &&
      t[i - 2] === g[j - 1] &&
      d[i - 2]![j - 2]! + 1 === cur
    ) {
      acc.push("trans");
      walk(i - 2, j - 2, acc);
      acc.pop();
    }
    if (i > 0 && j > 0 && d[i - 1]![j - 1]! + 1 === cur) {
      acc.push("sub");
      walk(i - 1, j - 1, acc);
      acc.pop();
    }
    if (i > 0 && d[i - 1]![j]! + 1 === cur) {
      acc.push("del");
      walk(i - 1, j, acc);
      acc.pop();
    }
    if (j > 0 && d[i]![j - 1]! + 1 === cur) {
      acc.push("ins");
      walk(i, j - 1, acc);
      acc.pop();
    }
  };
  walk(t.length, g.length, []);
  return out;
}

interface Region {
  ts: number;
  te: number;
  gs: number;
  ge: number;
  ops: number;
  trans: boolean;
  /** The non-match steps of the region, in order (empty for a transposition). */
  steps: Step[];
}

function buildRegions(steps: Step[]): Region[] {
  const regions: Region[] = [];
  let ti = 0;
  let gi = 0;
  let open: Region | null = null;
  for (const s of steps) {
    if (s === "match") {
      open = null;
      ti++;
      gi++;
      continue;
    }
    if (s === "trans") {
      regions.push({ ts: ti, te: ti + 2, gs: gi, ge: gi + 2, ops: 1, trans: true, steps: [] });
      open = null;
      ti += 2;
      gi += 2;
      continue;
    }
    if (!open) {
      open = { ts: ti, te: ti, gs: gi, ge: gi, ops: 0, trans: false, steps: [] };
      regions.push(open);
    }
    open.ops++;
    open.steps.push(s);
    if (s !== "ins") {
      ti++;
      open.te = ti;
    }
    if (s !== "del") {
      gi++;
      open.ge = gi;
    }
  }
  return regions;
}

// ---------------------------------------------------------------------------
// Region classification
// ---------------------------------------------------------------------------

function soundRewrite(t: string, g: string, r: Region): boolean {
  const diff = r.ge - r.gs - (r.te - r.ts);
  for (const [a, b] of CONSONANT_PAIRS) {
    if (b.length - a.length !== diff) continue;
    for (let p = Math.max(0, r.te - a.length); p <= r.ts; p++) {
      if (t.substr(p, a.length) !== a) continue;
      const gStart = r.gs - (r.ts - p);
      if (gStart >= 0 && g.substr(gStart, b.length) === b) return true;
    }
  }
  return false;
}

function classifyRegion(
  t: string,
  g: string,
  r: Region,
  del: Set<number>,
  add: Set<string>,
  targetHasVowel: boolean,
): SpellingCategory {
  const ts = t.slice(r.ts, r.te);
  const gs = g.slice(r.gs, r.ge);

  if (r.trans) {
    if ((ts === "ie" && gs === "ei") || (ts === "ei" && gs === "ie")) return "ie_ei";
    return "transposition";
  }

  if (gs === "" && ts.length === 1 && (t[r.ts - 1] === ts || t[r.ts + 1] === ts)) {
    return "double_missing";
  }
  if (ts === "" && gs.length === 1 && isConsonant(gs)) {
    const left = t[r.ts - 1] === gs && t[r.ts] !== gs && t[r.ts - 2] !== gs;
    const right = t[r.ts] === gs && t[r.ts - 1] !== gs && t[r.ts + 1] !== gs;
    if (left || right) return "double_extra";
  }

  if (gs === "" && ts !== "") {
    let all = true;
    for (let i = r.ts; i < r.te; i++) if (!del.has(i)) all = false;
    if (all) return "silent_letter";
  }
  if (ts === "" && gs.length === 1 && add.has(`${r.ts}:${gs}`)) return "silent_letter";

  if (soundRewrite(t, g, r)) return "consonant_sound";

  const allVowel = (s: string) => [...s].every(isVowel);
  if (targetHasVowel && (ts !== "" || gs !== "") && allVowel(ts) && allVowel(gs)) return "vowel";

  if (ts.length === 1 && gs.length === 1 && isNeighbour(ts, gs)) return "keyboard_slip";
  if (ts === "" && gs.length === 1 && (isNeighbour(t[r.ts - 1], gs) || isNeighbour(t[r.ts], gs))) {
    return "keyboard_slip";
  }
  return "other";
}

/** The sub-region made of steps [from, to) of a (non-transposition) region. */
function subRegion(r: Region, from: number, to: number): Region {
  let ti = r.ts;
  let gi = r.gs;
  for (let k = 0; k < from; k++) {
    if (r.steps[k] !== "ins") ti++;
    if (r.steps[k] !== "del") gi++;
  }
  const sub: Region = { ts: ti, te: ti, gs: gi, ge: gi, ops: to - from, trans: false, steps: [] };
  for (let k = from; k < to; k++) {
    const s = r.steps[k]!;
    sub.steps.push(s);
    if (s !== "ins") sub.te = ++ti;
    if (s !== "del") sub.ge = ++gi;
  }
  return sub;
}

/**
 * Cost of an explanation, compared in order: unexplained ("other") edits,
 * then slips (transposition, keyboard_slip), since a slip only applies when
 * no sound rule explains the edit, then the number of chunks.
 */
type Score = [others: number, slips: number, chunks: number];

function scoreOf(cats: readonly SpellingCategory[]): Score {
  let others = 0;
  let slips = 0;
  for (const c of cats) {
    if (c === "other") others++;
    else if (c === "transposition" || c === "keyboard_slip") slips++;
  }
  return [others, slips, cats.length];
}

function lessThan(a: Score, b: Score): boolean {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k]! < b[k]!;
  return false;
}

/**
 * Explain a region of adjacent edits. The region may hold edits of different
 * kinds side by side (c->s next to i->e in "city" -> "sety"), so it is split
 * into contiguous chunks of its steps, each classified on its own, and the
 * split with the lowest score wins. Fewer chunks break ties, so a
 * multi-letter rewrite such as ph->f stays one chunk.
 */
function explainRegion(
  t: string,
  g: string,
  r: Region,
  del: Set<number>,
  add: Set<string>,
  targetHasVowel: boolean,
): SpellingCategory[] {
  if (r.trans || r.steps.length <= 1) return [classifyRegion(t, g, r, del, add, targetHasVowel)];
  const n = r.steps.length;
  const best: SpellingCategory[][] = [[]];
  for (let k = 1; k <= n; k++) {
    let cur: SpellingCategory[] | null = null;
    let curScore: Score | null = null;
    for (let j = 0; j < k; j++) {
      const c = classifyRegion(t, g, subRegion(r, j, k), del, add, targetHasVowel);
      const cats = [...best[j]!, c];
      const score = scoreOf(cats);
      if (!curScore || lessThan(score, curScore)) {
        cur = cats;
        curScore = score;
      }
    }
    best.push(cur!);
  }
  return best[n]!;
}

const SOUND_CATEGORIES: readonly SpellingCategory[] = [
  "double_missing",
  "double_extra",
  "silent_letter",
  "consonant_sound",
  "vowel",
  "ending_suffix",
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function classifySpelling(accepted: string[], given: string): SpellingDiagnosis | null {
  const g = normalizeAnswer(given);
  const targets = accepted.map(normalizeAnswer);
  if (targets.includes(g)) return null;
  if (g === "" || targets.length === 0) return { kind: "unrelated" };

  let best = targets[0]!;
  let bestMatrix = damerauMatrix(best, g);
  let bestDist = bestMatrix[best.length]![g.length]!;
  for (const cand of targets.slice(1)) {
    const m = damerauMatrix(cand, g);
    const dist = m[cand.length]![g.length]!;
    if (dist < bestDist) {
      best = cand;
      bestMatrix = m;
      bestDist = dist;
    }
  }
  if (bestDist > Math.max(2, Math.floor(0.4 * best.length))) return { kind: "unrelated" };

  if (findSuffixSwap(best, g)) {
    return { kind: "spelling", categories: ["ending_suffix"], typo: false };
  }

  const del = silentDeletionSites(best);
  const add = silentAdditionSites(best);
  const targetHasVowel = [...best].some(isVowel);
  // Among the tied minimum alignments, keep the one with the fewest
  // unexplained ("other") edits, then the fewest slips; ties keep the first
  // (preferred) one.
  let found = new Set<SpellingCategory>();
  let edits = 0;
  let bestScore: [number, number] | null = null;
  for (const steps of alignSteps(best, g, bestMatrix)) {
    const all: SpellingCategory[] = [];
    let ops = 0;
    for (const r of buildRegions(steps)) {
      ops += r.ops;
      all.push(...explainRegion(best, g, r, del, add, targetHasVowel));
    }
    const [others, slips] = scoreOf(all);
    if (!bestScore || others < bestScore[0] || (others === bestScore[0] && slips < bestScore[1])) {
      bestScore = [others, slips];
      found = new Set(all);
      edits = ops;
      if (others === 0 && slips === 0) break;
    }
  }
  if (found.size === 0) found.add("other");

  const soundCount = SOUND_CATEGORIES.filter((c) => found.has(c)).length;
  if (soundCount >= 2 && targetHasVowel) found.add("phonetic");

  const categories = SPELLING_CATEGORIES.filter((c) => found.has(c));
  const typo = edits === 1 && categories.length === 1 &&
    (categories[0] === "transposition" || categories[0] === "keyboard_slip");
  return { kind: "spelling", categories, typo };
}

export function patternApplies(category: SpellingCategory, word: string): boolean {
  const w = normalizeAnswer(word);
  switch (category) {
    case "double_missing":
      return /([a-z])\1/.test(w);
    case "double_extra":
      for (let i = 0; i < w.length; i++) {
        if (isConsonant(w[i]) && w[i - 1] !== w[i] && w[i + 1] !== w[i]) return true;
      }
      return false;
    case "ie_ei":
      return w.includes("ie") || w.includes("ei");
    case "silent_letter":
      return silentDeletionSites(w).size > 0 || silentAdditionSites(w).size > 0;
    case "ending_suffix":
      return SUFFIX_SETS.some((set) => set.some((s) => w.endsWith(s) && w.length > s.length));
    case "consonant_sound":
      return CONSONANT_PAIRS.some(([a]) => w.includes(a));
    case "vowel":
    case "phonetic":
      return [...w].some(isVowel);
    default:
      return false;
  }
}
