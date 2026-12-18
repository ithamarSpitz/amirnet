// Spelling practice and transfer tasks (DEC-35 item 05): choosing the category and the
// words for a learning day. Pure; the store reads live in `loadSpellingInput`.

import type { PlanTask } from "../core/planner";
import type { LearningStore, SpellingErrors } from "../data/learningStore";
import {
  analyseSpelling,
  type PatternStatus,
  type SpellingDay,
} from "./spellingPatterns";
import { PATTERN_CATEGORIES, patternApplies, type SpellingCategory } from "./spelling";

export const PRACTICE_MINUTES = 4;
export const TRANSFER_MINUTES = 2;
const MAX_WORDS = 4;
const MIN_WORDS = 2;
const DUE_GAP_DAYS = 2;

export type SpellingTaskKind = "practice" | "transfer";

/**
 * English words the rule card of a category shows (examples and the exception). They are
 * never chosen as task words, and the card text must contain every one of them.
 */
export const RULE_WORDS: Record<string, readonly string[]> = {
  double_missing: ["happy", "dinner", "visit"],
  double_extra: ["paper", "tiger", "visit"],
  ie_ei: ["believe", "receive", "seize"],
  vowel: ["hop", "hope", "have"],
  silent_letter: ["knife", "write", "climb"],
  ending_suffix: ["comfortable", "possible", "inevitable"],
  consonant_sound: ["city", "cat", "special"],
  phonetic: ["station", "nation", "mission"],
};

export function isPatternCategory(c: string): c is SpellingCategory {
  return (PATTERN_CATEGORIES as readonly string[]).includes(c);
}

/** `spell:<category>:<senseId>+<senseId>...` or `transfer:<category>:<senseId>+...`. */
export function parseSpellingTask(
  taskId: string,
): { kind: SpellingTaskKind; category: SpellingCategory; senseIds: string[] } | null {
  const m = /^(spell|transfer):([a-z_]+):(.+)$/.exec(taskId);
  if (!m) return null;
  const category = m[2] as string;
  if (!isPatternCategory(category)) return null;
  const senseIds = (m[3] as string).split("+").filter((x) => x !== "");
  if (senseIds.length === 0) return null;
  return { kind: m[1] === "spell" ? "practice" : "transfer", category, senseIds };
}

export type LemmaOf = (senseId: string) => string | null | undefined;

export type SpellingPlanInput = {
  errors: SpellingErrors;
  /** Learning days in `seq` order (all earlier than the plan being built). */
  days: SpellingDay[];
  lemmaOf: LemmaOf;
  /** Sense ids that are learned or assessed in the plan being built. */
  excluded: ReadonlySet<string>;
};

export type SpellingPlan = {
  practice: PlanTask | null;
  /** Whether the practice is due (the 3-day guarantee), so the planner must place it. */
  practiceDue: boolean;
  transfer: PlanTask | null;
};

/** Read what the planning needs (any failure rejects; the caller plans without spelling). */
export async function loadSpellingInput(
  store: LearningStore,
): Promise<{ errors: SpellingErrors; days: SpellingDay[] }> {
  const [errors, summaries] = await Promise.all([store.listSpellingErrors(), store.listLearningDays()]);
  const ordered = [...summaries].sort((a, b) => a.seq - b.seq);
  const days = await Promise.all(
    ordered.map(async (s): Promise<SpellingDay> => {
      const [plan, attempts] = await Promise.all([store.getPlanBySeq(s.seq), store.listPlanAttempts(s.id)]);
      return {
        planId: s.id,
        seq: s.seq,
        tasks: (plan?.tasks ?? []).map((x) => ({ taskId: x.taskId, status: x.status })),
        attempts,
      };
    }),
  );
  return { errors, days };
}

const ACTIVE = (s: PatternStatus): boolean => s.status === "supported" || s.status === "practising";

/** Plan the spelling tasks of the next learning day (neither, one or both). */
export function planSpelling(input: SpellingPlanInput): SpellingPlan {
  const { errors, days, lemmaOf, excluded } = input;
  const none: SpellingPlan = { practice: null, practiceDue: false, transfer: null };
  if (days.length === 0) return none;
  const lastSeq = days[days.length - 1]?.seq ?? 0;
  const newSeq = lastSeq + 1;
  const statuses = analyseSpelling({ errors, days, lemmaOf, currentSeq: lastSeq });
  const active = statuses.filter(ACTIVE);
  if (active.length === 0) return none;

  // Evidence of the words: studied senses, first study day, previous task words.
  const firstStudy = new Map<string, number>();
  const usedItems = new Set<string>();
  for (const d of days) {
    for (const a of d.attempts) {
      usedItems.add(a.itemId);
      for (const s of a.senseIds) if (!firstStudy.has(s)) firstStudy.set(s, d.seq);
    }
  }
  const studied = [...firstStudy.keys()].sort();

  const rowsOf = (cat: SpellingCategory) =>
    errors.recent.filter((r) => r.categories.includes(cat) && r.source === "study" && !r.typo);
  const anyRowSenses = (cat: SpellingCategory) =>
    new Set(errors.recent.filter((r) => r.categories.includes(cat)).map((r) => r.senseId));

  const plannedSeqs = (prefix: string): number[] =>
    days.filter((d) => d.tasks.some((x) => x.taskId.startsWith(prefix))).map((d) => d.seq);
  const lastPlanned = (prefix: string): number => Math.max(-1, ...plannedSeqs(prefix));

  // The first learning day on which each active category counted as supported.
  const supportedSeq = new Map<SpellingCategory, number>();
  for (const d of days) {
    if (supportedSeq.size === active.length) break;
    const at = analyseSpelling({ errors, days, lemmaOf, currentSeq: d.seq });
    for (const s of at) {
      if (ACTIVE(s) && active.some((a) => a.category === s.category) && !supportedSeq.has(s.category)) {
        supportedSeq.set(s.category, d.seq);
      }
    }
  }

  const eligible = (cat: SpellingCategory, extraExcluded: ReadonlySet<string>): string[] => {
    const banned = new Set(RULE_WORDS[cat] ?? []);
    return studied.filter((id) => {
      if (excluded.has(id) || extraExcluded.has(id)) return false;
      const lemma = lemmaOf(id);
      if (typeof lemma !== "string" || lemma === "") return false;
      if (banned.has(lemma.toLowerCase())) return false;
      return patternApplies(cat, lemma);
    });
  };
  const transferred = (cat: SpellingCategory): Set<string> => {
    const ids = new Set<string>();
    const prefix = `gen:spell-transfer:${cat}:`;
    for (const it of usedItems) if (it.startsWith(prefix)) ids.add(it.slice(prefix.length));
    return ids;
  };
  const practised = (cat: SpellingCategory): Set<string> => {
    const ids = new Set<string>();
    const prefix = `gen:spell-practice:${cat}:`;
    for (const it of usedItems) if (it.startsWith(prefix)) ids.add(it.slice(prefix.length));
    return ids;
  };

  const practiceWords = (cat: SpellingCategory): string[] => {
    const rowCount = new Map<string, number>();
    for (const r of rowsOf(cat)) rowCount.set(r.senseId, (rowCount.get(r.senseId) ?? 0) + 1);
    const pool = eligible(cat, transferred(cat));
    const withRows = pool
      .filter((id) => rowCount.has(id))
      .sort((a, b) => (rowCount.get(b) as number) - (rowCount.get(a) as number) || (a < b ? -1 : 1));
    const done = practised(cat);
    const others = pool
      .filter((id) => !rowCount.has(id))
      .sort((a, b) => Number(done.has(a)) - Number(done.has(b)) || (a < b ? -1 : 1));
    return [...withRows, ...others].slice(0, MAX_WORDS);
  };

  // ---- practice ----
  let practice: PlanTask | null = null;
  let practiceDue = false;
  let practiceCat: SpellingCategory | null = null;
  const order = (a: PatternStatus, b: PatternStatus) =>
    PATTERN_CATEGORIES.indexOf(a.category) - PATTERN_CATEGORIES.indexOf(b.category);
  const isDue = (s: PatternStatus): boolean => {
    const recent = plannedSeqs(`spell:${s.category}:`).some((q) => q > newSeq - 1 - DUE_GAP_DAYS);
    if (recent) return false;
    const sup = supportedSeq.get(s.category) ?? newSeq;
    return newSeq - sup >= DUE_GAP_DAYS || s.practiceSeq !== null;
  };
  const dueList = active
    .filter(isDue)
    .sort((a, b) => lastPlanned(`spell:${a.category}:`) - lastPlanned(`spell:${b.category}:`) || order(a, b));
  const dueCat = dueList.find((s) => practiceWords(s.category).length >= MIN_WORDS);
  let chosen: PatternStatus | undefined = dueCat;
  if (dueCat) practiceDue = true;
  else {
    chosen = active
      .filter(
        (s) =>
          !plannedSeqs(`spell:${s.category}:`).includes(lastSeq) &&
          practiceWords(s.category).length >= MIN_WORDS,
      )
      .sort((a, b) => rowsOf(b.category).length - rowsOf(a.category).length || order(a, b))[0];
  }
  let words: string[] = [];
  if (chosen) {
    words = practiceWords(chosen.category);
    practiceCat = chosen.category;
    practice = {
      id: `spell:${chosen.category}:${words.join("+")}`,
      kind: "spelling_practice",
      minutes: PRACTICE_MINUTES,
      dueAt: null,
      order: 0,
    };
  }

  // ---- transfer ----
  let transfer: PlanTask | null = null;
  const candidates = statuses
    .filter((s) => s.status === "practising" && s.category !== practiceCat)
    .sort((a, b) => lastPlanned(`transfer:${a.category}:`) - lastPlanned(`transfer:${b.category}:`) || order(a, b));
  for (const s of candidates) {
    const cat = s.category;
    const never = new Set([...practised(cat), ...transferred(cat), ...words]);
    const withRows = anyRowSenses(cat);
    const pool = eligible(cat, never).filter((id) => !withRows.has(id));
    const sup = supportedSeq.get(cat) ?? 0;
    const after = pool.filter((id) => (firstStudy.get(id) ?? 0) > sup);
    const picked = [...after, ...pool.filter((id) => !after.includes(id))].slice(0, 2);
    if (picked.length < MIN_WORDS) continue;
    transfer = {
      id: `transfer:${cat}:${picked.join("+")}`,
      kind: "spelling_transfer",
      minutes: TRANSFER_MINUTES,
      dueAt: null,
      order: 0,
    };
    break;
  }
  return { practice, practiceDue, transfer };
}
