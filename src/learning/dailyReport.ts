// The report of one learning day (DEC-35 item 08), computed from the day's attempts and the
// evidence history. Nothing is stored, so any past day can be reported again.
//
// Same-day results (the day's tasks, the same-day recall, the assessment) and long-term
// status (evaluateSense) are kept apart: a good same-day result never confirms a word.

import { evaluateSense, type EvidenceEvent, type SenseState } from "../core/mastery";
import type { PlanAttempt, SpellingErrors } from "../data/learningStore";
import { withoutRuleAttempts } from "./grammarTasks";
import { PATTERN_CATEGORIES, type SpellingCategory } from "./spelling";
import { isShownPattern, type PatternStatus } from "./spellingPatterns";
import {
  focusNext,
  generatedItemKind,
  skillForKind,
  skillStatus,
  skillTotals,
  type SkillTotals,
  type WordSkillRow,
} from "./wordSkills";

export type SlotKind = "task" | "recall" | "assessment" | "practice" | "spelling" | "game" | "grammar";

/** Wrong answers of one sense or skill in a day from which it counts as recurring. */
export const RECURRING_ERRORS = 2;

export type ParsedSlot = { task: string; kind: SlotKind; round: number };

/** The task part of a `<planId>:<taskId>|<itemId>` slot, or null for another plan's slot. */
export function parseSlot(planId: string, slot: string): ParsedSlot | null {
  const prefix = `${planId}:`;
  if (!slot.startsWith(prefix)) return null;
  const bar = slot.indexOf("|");
  const task = slot.slice(prefix.length, bar === -1 ? undefined : bar);
  if (task.startsWith("spell:") || task.startsWith("transfer:")) return { task, kind: "spelling", round: 0 };
  if (task.startsWith("game:")) return { task, kind: "game", round: 0 };
  if (/^(glesson|grelesson|gcheck):/.test(task)) return { task, kind: "grammar", round: 0 };
  if (task === "assess") return { task, kind: "assessment", round: 0 };
  if (task.startsWith("recall:")) return { task, kind: "recall", round: 0 };
  // Practice-set items that are not a planned slot (helper, rewrite, filler, replacement).
  if (task === "set") return { task, kind: "practice", round: 0 };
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
  /** One row and one total contribution per word, regardless of answer count. */
  wordSkills?: { rows: WordSkillRow[]; totals: SkillTotals };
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
  /** Kind of a pack exercise by item id; generated kinds are resolved internally. */
  itemKindOf?: (itemId: string) => "choice" | "match" | "typed" | null;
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
  // Grammar answers (a rule is not a word) never join the vocabulary tallies.
  const slots = withoutRuleAttempts(input.attempts).map((a) => ({ a, slot: parseSlot(input.planId, a.taskSlotId) }));
  const counted = slots.filter(
    (x) =>
      x.slot !== null &&
      x.slot.kind !== "practice" &&
      x.slot.kind !== "spelling" &&
      x.slot.kind !== "game" &&
      x.slot.kind !== "grammar",
  );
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

  const wordSkillSenses = [
    ...new Set([
      ...studied,
      ...idsWithPrefix(input.taskIds, "check:"),
      ...idsWithPrefix(input.taskIds, "recall:"),
      ...slots.filter((x) => x.slot?.kind !== "game" && x.slot?.kind !== "grammar").flatMap((x) => x.a.senseIds),
    ]),
  ];

  const resolved = slots
    .filter((x) => x.slot !== null && x.slot.kind !== "game" && x.slot.kind !== "grammar")
    .map(({ a }) => {
      const itemKind = input.itemKindOf?.(a.itemId) ?? generatedItemKind(a.itemId);
      return {
        attempt: a,
        skill: skillForKind(itemKind),
        answer: {
          opportunityId: a.opportunityId,
          phase: a.phase,
          outcome: a.outcome,
          confidence: a.confidence,
          aided: a.aided,
          submittedAt: a.submittedAt,
          itemKind,
          itemValid: a.outcome !== "invalid_item",
        },
      };
    });
  const wordSkillRows: WordSkillRow[] = wordSkillSenses.map((senseId) => {
    const forWord = resolved.filter((x) => x.attempt.senseIds.includes(senseId));
    const meaning = skillStatus(
      forWord.filter((x) => x.skill === "meaning").map((x) => x.answer),
      input.now,
    );
    const spelling = skillStatus(
      forWord.filter((x) => x.skill === "spelling").map((x) => x.answer),
      input.now,
    );
    return { senseId, meaning, spelling, focus: focusNext(meaning, spelling) };
  });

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
    wordSkills: { rows: wordSkillRows, totals: skillTotals(wordSkillRows) },
  };
}

export type GamesPart = {
  /** Games played that day (distinct game tasks with an answered item). */
  played: number;
  /** First checks of the day's game items, and how many were right. */
  checks: Tally;
};

/** The games line of a day's report. Game answers never join the study tallies. */
export function buildGamesPart(input: { planId: string; attempts: PlanAttempt[] }): GamesPart {
  const tasks = new Set<string>();
  const checks: Tally = { correct: 0, total: 0 };
  for (const a of input.attempts) {
    const slot = parseSlot(input.planId, a.taskSlotId);
    if (slot?.kind !== "game") continue;
    tasks.add(slot.task);
    checks.total++;
    if (a.outcome === "correct") checks.correct++;
  }
  return { played: tasks.size, checks };
}

export type GrammarPart = {
  /** Grammar lessons (first lessons and re-lessons) and checks done that day. */
  lessons: number;
  checks: number;
  /** Every item answered in the day's grammar tasks. */
  items: Tally;
};

/** The grammar line of a day's report. Grammar answers never join the study tallies. */
export function buildGrammarPart(input: {
  planId: string;
  attempts: PlanAttempt[];
  tasks: { taskId: string; status: "pending" | "done" }[];
}): GrammarPart {
  const done = input.tasks.filter((x) => x.status === "done");
  const items: Tally = { correct: 0, total: 0 };
  for (const a of input.attempts) {
    if (parseSlot(input.planId, a.taskSlotId)?.kind !== "grammar") continue;
    items.total++;
    if (a.outcome === "correct") items.correct++;
  }
  return {
    lessons: done.filter((x) => /^(glesson|grelesson):/.test(x.taskId)).length,
    checks: done.filter((x) => x.taskId.startsWith("gcheck:")).length,
    items,
  };
}

export type SpellingPart = {
  /** True when the day has any answered spelling practice or transfer slot. */
  hasSlots: boolean;
  /** Pattern categories (supported or later) with at least one error on the day. */
  rows: { category: SpellingCategory; errors: number }[];
  /** Result of the day's spelling practice tasks, or null when none was done. */
  practice: Tally | null;
  /** Transfer of the day: the rule applied in `applied` of `counted` words, or null. */
  transfer: { applied: number; counted: number } | null;
};

const isPattern = (c: string): c is SpellingCategory => (PATTERN_CATEGORIES as readonly string[]).includes(c);

/** The spelling part of a day's report. Kept apart from buildDailyReport. Counts only, no text. */
export function buildSpellingPart(input: {
  planId: string;
  attempts: PlanAttempt[];
  errors: SpellingErrors;
  statuses: PatternStatus[];
}): SpellingPart {
  const spelling = input.attempts.filter((a) => parseSlot(input.planId, a.taskSlotId)?.kind === "spelling");
  const shown = new Set(input.statuses.filter((s) => isShownPattern(s.status)).map((s) => s.category));

  const perCategory = new Map<SpellingCategory, number>();
  for (const r of input.errors.recent) {
    if (r.planId !== input.planId || r.typo) continue;
    for (const c of new Set(r.categories.filter(isPattern))) perCategory.set(c, (perCategory.get(c) ?? 0) + 1);
  }
  for (const c of input.errors.counts) {
    if (c.planId !== input.planId || c.typo || !isPattern(c.category)) continue;
    perCategory.set(c.category, (perCategory.get(c.category) ?? 0) + c.n);
  }
  const rows = PATTERN_CATEGORIES.filter((c) => shown.has(c) && (perCategory.get(c) ?? 0) > 0).map((category) => ({
    category,
    errors: perCategory.get(category) ?? 0,
  }));

  const practiced = spelling.filter((a) => parseSlot(input.planId, a.taskSlotId)?.task.startsWith("spell:"));
  const transferred = spelling.filter((a) => parseSlot(input.planId, a.taskSlotId)?.task.startsWith("transfer:"));

  let transfer: SpellingPart["transfer"] = null;
  if (transferred.length > 0) {
    const cats = new Set<string>();
    for (const a of transferred) {
      const m = /^gen:spell-transfer:([^:]+):/.exec(a.itemId);
      if (m?.[1]) cats.add(m[1]);
    }
    let notApplied = 0;
    for (const r of input.errors.recent) {
      if (r.planId === input.planId && r.source === "spell_transfer" && r.categories.some((c) => cats.has(c))) {
        notApplied++;
      }
    }
    for (const c of input.errors.counts) {
      if (c.planId === input.planId && c.source === "spell_transfer" && cats.has(c.category)) notApplied += c.n;
    }
    transfer = { applied: Math.max(0, transferred.length - notApplied), counted: transferred.length };
  }

  return {
    hasSlots: spelling.length > 0,
    rows,
    practice:
      practiced.length > 0
        ? { correct: practiced.filter((a) => a.outcome === "correct").length, total: practiced.length }
        : null,
    transfer,
  };
}
