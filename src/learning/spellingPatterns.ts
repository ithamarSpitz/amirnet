// Spelling patterns: hypotheses from repeated evidence, trend and transfer. Pure and
// stateless: the resolution day is found by replaying the learning days in order.

import type { Exercise } from "../content/exercise";
import type { LearningStore, PlanAttempt, SpellingErrors } from "../data/learningStore";
import { t } from "../i18n/index.ts";
import {
  PATTERN_CATEGORIES,
  patternApplies,
  type SpellingCategory,
  type SpellingDiagnosis,
} from "./spelling";

export type PatternState = "none" | "possible" | "supported" | "practising" | "resolved";
export type TrendKind = "decreasing" | "increasing" | "steady" | "insufficient";
export type TransferResult = "applied" | "not_applied";

export type SpellingDay = {
  planId: string;
  seq: number;
  tasks: { taskId: string; status: "pending" | "done" }[];
  attempts: PlanAttempt[];
};

export type SpellingAnalysisInput = {
  errors: SpellingErrors;
  /** Learning days in `seq` order. */
  days: SpellingDay[];
  lemmaOf(senseId: string): string | null | undefined;
  currentSeq: number;
};

export type DayPoint = { seq: number; errors: number; attempts: number };

export type PatternTrend = {
  kind: TrendKind;
  /** Error rate before / after the split; null when a side has no attempts. */
  before: number | null;
  after: number | null;
};

export type PatternStatus = {
  category: SpellingCategory;
  status: PatternState;
  trend: PatternTrend;
  /** Per learning day, for the progress view. */
  series: DayPoint[];
  /** Per transfer attempt, oldest first. */
  transfer: TransferResult[];
  /** First learning day (seq) on which the pattern counted as resolved, or null. */
  resolvedSeq: number | null;
  /** First learning day (seq) on which a practice of the category finished, or null. */
  practiceSeq: number | null;
};

const MIN_ROWS = 3;
const MIN_SPREAD = 2;
const MIN_SIDE_ATTEMPTS = 6;
const BEFORE_DAYS = 14;
const CLEAN_WINDOW = 10;

type Row = { seq: number; senseId: string };

const isCategory = (c: string, cat: SpellingCategory): boolean => c === cat;

function narrow(categories: string[]): SpellingCategory[] {
  return PATTERN_CATEGORIES.filter((c) => categories.includes(c));
}

function hypothesis(rows: Row[]): "none" | "possible" | "supported" {
  if (rows.length === 0) return "none";
  const senses = new Set(rows.map((r) => r.senseId));
  const days = new Set(rows.map((r) => r.seq));
  return rows.length >= MIN_ROWS && senses.size >= MIN_SPREAD && days.size >= MIN_SPREAD
    ? "supported"
    : "possible";
}

function practiceDay(days: SpellingDay[], cat: SpellingCategory): number | null {
  const prefix = `spell:${cat}:`;
  for (const d of days) {
    if (d.tasks.some((x) => x.status === "done" && x.taskId.startsWith(prefix))) return d.seq;
  }
  return null;
}

function rate(points: DayPoint[]): { rate: number | null; attempts: number } {
  let e = 0;
  let a = 0;
  for (const p of points) {
    e += p.errors;
    a += p.attempts;
  }
  return { rate: a === 0 ? null : e / a, attempts: a };
}

function trendOf(series: DayPoint[], practice: number | null): PatternTrend {
  let before: DayPoint[];
  let after: DayPoint[];
  if (practice !== null) {
    const at = series.findIndex((p) => p.seq === practice);
    const end = at < 0 ? series.length : at + 1;
    before = series.slice(Math.max(0, end - BEFORE_DAYS), end);
    after = series.slice(end);
  } else {
    const used = series.filter((p) => p.attempts > 0);
    const half = Math.ceil(used.length / 2);
    before = used.slice(0, half);
    after = used.slice(half);
  }
  const b = rate(before);
  const a = rate(after);
  const out = { before: b.rate, after: a.rate };
  if (b.attempts < MIN_SIDE_ATTEMPTS || a.attempts < MIN_SIDE_ATTEMPTS) {
    return { kind: "insufficient", ...out };
  }
  const br = b.rate as number;
  const ar = a.rate as number;
  if (ar <= 0.6 * br) return { kind: "decreasing", ...out };
  if (ar >= 1.25 * br && ar - br >= 0.1) return { kind: "increasing", ...out };
  return { kind: "steady", ...out };
}

export function analyseSpelling(input: SpellingAnalysisInput): PatternStatus[] {
  const days = input.days.filter((d) => d.seq <= input.currentSeq);
  const seqOfPlan = new Map(days.map((d) => [d.planId, d.seq]));
  const { recent, counts } = input.errors;

  const rowsFor = (cat: SpellingCategory, pred: (r: (typeof recent)[number]) => boolean) =>
    recent.filter((r) => {
      if (!seqOfPlan.has(r.planId) || !pred(r)) return false;
      return narrow(r.categories).some((c) => isCategory(c, cat));
    });

  return PATTERN_CATEGORIES.map((cat): PatternStatus => {
    // Hypothesis rows: study, not a typo, recent only.
    const hypRows: Row[] = rowsFor(cat, (r) => r.source === "study" && !r.typo).map((r) => ({
      seq: seqOfPlan.get(r.planId) as number,
      senseId: r.senseId,
    }));

    // Per-day trend series (long term: rows and counts).
    const errorsByDay = new Map<number, number>();
    for (const r of rowsFor(cat, (x) => x.source === "study" && !x.typo && !x.aided)) {
      const s = seqOfPlan.get(r.planId) as number;
      errorsByDay.set(s, (errorsByDay.get(s) ?? 0) + 1);
    }
    for (const c of counts) {
      const s = seqOfPlan.get(c.planId);
      if (s === undefined) continue;
      if (c.source !== "study" || c.typo || c.aided || c.category !== cat) continue;
      errorsByDay.set(s, (errorsByDay.get(s) ?? 0) + c.n);
    }
    const applicable = (a: PlanAttempt): boolean => {
      if (a.evidenceType !== "recall" || a.aided || a.itemId.startsWith("gen:spell-")) return false;
      const lemma = input.lemmaOf(a.senseIds[0] ?? "");
      return typeof lemma === "string" && patternApplies(cat, lemma);
    };
    const series: DayPoint[] = days.map((d) => ({
      seq: d.seq,
      errors: errorsByDay.get(d.seq) ?? 0,
      attempts: d.attempts.filter(applicable).length,
    }));

    // Transfer results per attempt, oldest first, derived from numbers only.
    const transferPrefix = `gen:spell-transfer:${cat}:`;
    const transferRows = recent.filter((r) => r.source === "spell_transfer");
    const transferByDay: { seq: number; results: TransferResult[] }[] = [];
    for (const d of days) {
      const attempts = d.attempts.filter((a) => a.itemId.startsWith(transferPrefix));
      if (attempts.length === 0) continue;
      const rows = transferRows.filter((r) => r.planId === d.planId);
      const rowCounts = counts.filter((c) => c.planId === d.planId && c.source === "spell_transfer");
      const notApplied =
        rows.filter((r) => narrow(r.categories).includes(cat)).length +
        rowCounts.filter((c) => c.category === cat).reduce((s, c) => s + c.n, 0);
      const total = rows.length + rowCounts.filter((c) => c.category === "all").reduce((s, c) => s + c.n, 0);
      const correct = attempts.filter((a) => a.outcome === "correct").length;
      const applied = correct + Math.max(0, total - notApplied);
      transferByDay.push({
        seq: d.seq,
        results: [
          ...Array<TransferResult>(applied).fill("applied"),
          ...Array<TransferResult>(notApplied).fill("not_applied"),
        ],
      });
    }

    const practice = practiceDay(days, cat);

    // Attempts per day in order, with their errors, for the "last 10 applicable" window.
    const cleanAt = (upTo: number): boolean => {
      let need = CLEAN_WINDOW;
      for (let i = days.length - 1; i >= 0 && need > 0; i--) {
        const d = days[i] as SpellingDay;
        if (d.seq > upTo) continue;
        const n = d.attempts.filter(applicable).length;
        if (n === 0) continue;
        const dayErrors = errorsByDay.get(d.seq) ?? 0;
        // A day only partly inside the window counts its errors in full (conservative).
        if (dayErrors > 0) return false;
        need -= n;
      }
      return need <= 0;
    };

    const resolvedAt = (upTo: number): boolean => {
      if (practice === null || practice > upTo) return false;
      if (hypothesis(hypRows.filter((r) => r.seq <= upTo)) !== "supported") return false;
      const trend = trendOf(
        series.filter((p) => p.seq <= upTo),
        practice,
      );
      if (trend.kind !== "decreasing" && !cleanAt(upTo)) return false;
      const last2 = transferByDay
        .filter((t) => t.seq <= upTo)
        .flatMap((t) => t.results)
        .slice(-2);
      return last2.length === 2 && last2.every((r) => r === "applied");
    };

    let resolvedSeq: number | null = null;
    for (const d of days) {
      if (resolvedAt(d.seq)) {
        resolvedSeq = d.seq;
        break;
      }
    }

    const full = hypothesis(hypRows);
    let status: PatternState;
    if (resolvedSeq !== null) {
      const later = hypRows.filter((r) => r.seq > (resolvedSeq as number));
      status = hypothesis(later) === "supported" ? "supported" : "resolved";
    } else if (full === "supported") {
      status = practice !== null ? "practising" : "supported";
    } else {
      status = full;
    }

    return {
      category: cat,
      status,
      trend: trendOf(series, practice),
      series,
      transfer: transferByDay.flatMap((t) => t.results),
      resolvedSeq,
      practiceSeq: practice,
    };
  });
}

/** Statuses the learner may be told about as a likely pattern. */
export function isShownPattern(status: PatternState): boolean {
  return status === "supported" || status === "practising" || status === "resolved";
}

/** Read everything the analysis needs from the store (any failure rejects). */
export async function loadSpellingAnalysis(
  store: LearningStore,
  lemmaOf: (senseId: string) => string | null | undefined,
): Promise<PatternStatus[]> {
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
  const currentSeq = ordered.reduce((m, d) => Math.max(m, d.seq), 0);
  return analyseSpelling({ errors, days, lemmaOf, currentSeq });
}

/**
 * A note function for GameShell: the short rule of the first category of the diagnosis whose
 * pattern is supported, worded as a likely pattern. Null statuses give no notes.
 */
export function makeSpellingNote(
  statuses: PatternStatus[] | null,
): ((exercise: Exercise, diagnosis: SpellingDiagnosis) => string | null) | undefined {
  if (statuses === null) return undefined;
  return (_exercise, diagnosis) => {
    if (diagnosis.kind !== "spelling") return null;
    for (const cat of PATTERN_CATEGORIES) {
      if (!diagnosis.categories.includes(cat)) continue;
      const found = statuses.find((x) => x.category === cat);
      if (found && isShownPattern(found.status)) {
        return `${t("spelling.note.prefix")} ${t(`spelling.rule.${cat}.short`)}`;
      }
    }
    return null;
  };
}
