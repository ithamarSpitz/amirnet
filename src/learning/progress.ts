// The learner's cumulative progress (DEC-35 item 10), computed from her learning days, their
// daily reports and the evidence history. Nothing is stored.
//
// Long-term mastery comes only from evaluateSense; same-day scores are shown separately.

import { evaluateSense, type EvidenceEvent } from "../core/mastery";
import type { DailyReport } from "./dailyReport";

/** How many of the latest assessed days the score trend covers. */
export const TREND_DAYS = 7;

export type ProgressDay = {
  seq: number;
  localDay: string;
  assessed: boolean;
  /** The day's report; null when it could not be built. */
  report: DailyReport | null;
};

export type ScorePoint = { seq: number; correct: number; total: number; percent: number };

export type Progress = {
  completedDays: number;
  studied: string[];
  /** Senses whose long-term status is verified (evaluateSense). */
  confirmed: string[];
  /** Senses that are due for a delayed check or need relearning. */
  needReview: string[];
  /** Assessment score of each assessed day, oldest first. */
  scores: ScorePoint[];
  /** The last TREND_DAYS scores, oldest first. */
  trend: ScorePoint[];
  /** Last trend percent minus the first, or null with fewer than two scores. */
  improvement: number | null;
  /** Recurring errors over all days, with the number of days each recurred in. */
  recurring: { senses: { id: string; days: number }[]; skills: { id: string; days: number }[] };
  /** Past learning days, newest first. */
  days: { seq: number; localDay: string; assessed: boolean }[];
};

function tally(lists: string[][]): { id: string; days: number }[] {
  const counts = new Map<string, number>();
  for (const list of lists) for (const id of new Set(list)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .map(([id, days]) => ({ id, days }))
    .sort((a, b) => b.days - a.days || (a.id < b.id ? -1 : 1));
}

export function buildProgress(input: { days: ProgressDay[]; events: EvidenceEvent[]; now: Date }): Progress {
  const days = [...input.days].sort((a, b) => a.seq - b.seq);
  const reports = days.flatMap((d) => (d.report ? [d.report] : []));
  const studied = [...new Set(reports.flatMap((r) => r.studied))];

  const bySense = new Map<string, EvidenceEvent[]>();
  for (const e of input.events) {
    const list = bySense.get(e.senseId);
    if (list) list.push(e);
    else bySense.set(e.senseId, [e]);
  }
  const universe = [...new Set([...studied, ...bySense.keys()])].sort();
  const confirmed: string[] = [];
  const needReview: string[] = [];
  for (const id of universe) {
    const { state } = evaluateSense(bySense.get(id) ?? [], input.now);
    if (state === "verified") confirmed.push(id);
    else if (state === "delayed_due" || state === "relearning") needReview.push(id);
  }

  const scores: ScorePoint[] = [];
  for (const d of days) {
    const a = d.report?.assessment;
    if (d.assessed && a && a.total > 0) {
      scores.push({ seq: d.seq, correct: a.correct, total: a.total, percent: Math.round((100 * a.correct) / a.total) });
    }
  }
  const trend = scores.slice(-TREND_DAYS);
  const first = trend[0];
  const last = trend[trend.length - 1];

  return {
    completedDays: days.filter((d) => d.assessed).length,
    studied,
    confirmed,
    needReview,
    scores,
    trend,
    improvement: trend.length >= 2 && first && last ? last.percent - first.percent : null,
    recurring: {
      senses: tally(reports.map((r) => r.recurringErrors.senses)),
      skills: tally(reports.map((r) => r.recurringErrors.skills)),
    },
    days: days
      .map((d) => ({ seq: d.seq, localDay: d.localDay, assessed: d.assessed }))
      .reverse(),
  };
}
