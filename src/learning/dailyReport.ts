// The report of one learning day (DEC-35 item 08), computed from the day's attempts and the
// evidence history. Nothing is stored, so any past day can be reported again.
//
// Same-day results (the day's tasks, the same-day recall, the assessment) and long-term
// status (evaluateSense) are kept apart: a good same-day result never confirms a word.

import { evaluateSense, type EvidenceEvent, type SenseState } from "../core/mastery";
import type { PlanAttempt } from "../data/learningStore";

export type SlotKind = "task" | "recall" | "assessment" | "practice";

/** Wrong answers of one sense or skill in a day from which it counts as recurring. */
export const RECURRING_ERRORS = 2;

export type ParsedSlot = { task: string; kind: SlotKind; round: number };

/** The task part of a `<planId>:<taskId>|<itemId>` slot, or null for another plan's slot. */
export function parseSlot(planId: string, slot: string): ParsedSlot | null {
  const prefix = `${planId}:`;
  if (!slot.startsWith(prefix)) return null;
  const bar = slot.indexOf("|");
  const task = slot.slice(prefix.length, bar === -1 ? undefined : bar);
  if (task === "assess") return { task, kind: "assessment", round: 0 };
  if (task.startsWith("recall:")) return { task, kind: "recall", round: 0 };
  const m = /^practice(\d+)$/.exec(task);
  if (m) return { task, kind: "practice", round: Number(m[1]) };
  return { task, kind: "task", round: 0 };
}

export type Tally = { correct: number; total: number };

export type LongTermStatus = {
  senseId: string;
  state: SenseState;
  /** Only a verified sense is confirmed; everything else is "not yet confirmed". */
  confirmed: boolean;
};

export type DailyReport = {
  /** False for a day with no recorded attempts (created before the report existed). */
  hasDetail: boolean;
  /** Senses of the day's learn tasks. */
  studied: string[];
  /** Every sense the day touched: studied, checked, recalled or answered. */
  senses: string[];
  /** Same-day recall and assessment typed items, answered correctly and unaided. */
  independentRecall: Tally;
  assessment: Tally | null;
  strengths: string[];
  recurringErrors: { senses: string[]; skills: string[] };
  /** A wrong or aided answer in the same-day recall or the assessment, most problems first. */
  needsPractice: string[];
  practice: Tally & { rounds: number };
  longTerm: LongTermStatus[];
};

export type ReportInput = {
  planId: string;
  /** Task ids of the learning day. */
  taskIds: string[];
  attempts: PlanAttempt[];
  /** The learner's whole evidence history (for long-term status). */
  events: EvidenceEvent[];
  now: Date;
  /** Skill of an exercise by item id; unknown items give null. */
  skillOf?: (itemId: string) => string | null;
};

function idsWithPrefix(taskIds: string[], prefix: string): string[] {
  return taskIds.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
}

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function byCountThenId(counts: Map<string, number>, min: number): string[] {
  return [...counts.entries()]
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([id]) => id);
}

export function buildDailyReport(input: ReportInput): DailyReport {
  const studied = [...new Set(idsWithPrefix(input.taskIds, "learn:"))];
  const slots = input.attempts.map((a) => ({ a, slot: parseSlot(input.planId, a.taskSlotId) }));
  const counted = slots.filter((x) => x.slot !== null && x.slot.kind !== "practice");
  const practiced = slots.filter((x) => x.slot?.kind === "practice");

  const wrong = new Map<string, number>();
  const wrongSkills = new Map<string, number>();
  const problems = new Map<string, number>();
  const answered = new Set<string>();
  const flawed = new Set<string>();
  const recall: Tally = { correct: 0, total: 0 };
  const assess: Tally = { correct: 0, total: 0 };
  let hasAssessment = false;

  for (const { a, slot } of counted) {
    const incorrect = a.outcome === "incorrect";
    for (const id of a.senseIds) {
      answered.add(id);
      if (incorrect || a.aided) flawed.add(id);
      if (incorrect) bump(wrong, id);
    }
    if (incorrect) {
      const skill = input.skillOf?.(a.itemId) ?? null;
      if (skill !== null) bump(wrongSkills, skill);
    }
    if (slot?.kind === "recall" || slot?.kind === "assessment") {
      if (incorrect || a.aided) for (const id of a.senseIds) bump(problems, id);
      if (a.evidenceType === "recall") {
        recall.total++;
        if (a.outcome === "correct" && !a.aided) recall.correct++;
      }
    }
    if (slot?.kind === "assessment") {
      hasAssessment = true;
      assess.total++;
      if (a.outcome === "correct") assess.correct++;
    }
  }

  const senses = [
    ...new Set([
      ...studied,
      ...idsWithPrefix(input.taskIds, "check:"),
      ...idsWithPrefix(input.taskIds, "recall:"),
      ...counted.flatMap((x) => x.a.senseIds),
    ]),
  ];

  const practiceRounds = new Set(practiced.map((x) => x.slot?.round ?? 0));
  const longTerm = senses.map((senseId) => {
    const state = evaluateSense(
      input.events.filter((e) => e.senseId === senseId),
      input.now,
    ).state;
    return { senseId, state, confirmed: state === "verified" };
  });

  return {
    hasDetail: counted.length > 0,
    studied,
    senses,
    independentRecall: recall,
    assessment: hasAssessment ? assess : null,
    strengths: senses.filter((id) => answered.has(id) && !flawed.has(id)),
    recurringErrors: {
      senses: byCountThenId(wrong, RECURRING_ERRORS),
      skills: byCountThenId(wrongSkills, RECURRING_ERRORS),
    },
    needsPractice: byCountThenId(problems, 1),
    practice: {
      correct: practiced.filter((x) => x.a.outcome === "correct").length,
      total: practiced.length,
      rounds: practiceRounds.size,
    },
    longTerm,
  };
}
