import { readinessValid } from "./engine";

export interface Ratio {
  num: number;
  den: number;
}

export interface ClosedSectionInput {
  position: number;
  type: string;
  level: number;
  questions: { id: string; answer: number }[];
}

export interface Tally {
  allocated: number;
  answered: number;
  correct: number;
  wrong: number;
  unanswered: number;
  branching: Ratio;
  conditional: Ratio | null;
}

export interface SectionAnalysis extends Tally {
  position: number;
  type: string;
  level: number;
}

export interface TypeLevelAnalysis extends Tally {
  type: string;
  level: number;
}

export interface WrongItem {
  questionId: string;
  chosen: number | null;
  answer: number;
}

export interface ErrorAnalysis {
  sections: SectionAnalysis[];
  byTypeLevel: TypeLevelAnalysis[];
  wrongItems: WrongItem[];
}

function tally(allocated: number, answered: number, correct: number): Tally {
  return {
    allocated,
    answered,
    correct,
    wrong: answered - correct,
    unanswered: allocated - answered,
    branching: { num: correct, den: allocated },
    conditional: answered > 0 ? { num: correct, den: answered } : null,
  };
}

export function errorAnalysis(input: {
  sections: readonly ClosedSectionInput[];
  answers: Record<string, number | null>;
}): ErrorAnalysis {
  const sections: SectionAnalysis[] = [];
  const groups = new Map<string, { type: string; level: number; a: number; n: number; c: number }>();
  const wrongItems: WrongItem[] = [];

  for (const s of input.sections) {
    let answered = 0;
    let correct = 0;
    for (const q of s.questions) {
      const chosen = input.answers[q.id] ?? null;
      if (chosen !== null) answered++;
      if (chosen === q.answer) correct++;
      else wrongItems.push({ questionId: q.id, chosen, answer: q.answer });
    }
    const allocated = s.questions.length;
    sections.push({
      position: s.position,
      type: s.type,
      level: s.level,
      ...tally(allocated, answered, correct),
    });
    const key = `${s.type}|${s.level}`;
    const g = groups.get(key) ?? { type: s.type, level: s.level, a: 0, n: 0, c: 0 };
    g.a += allocated;
    g.n += answered;
    g.c += correct;
    groups.set(key, g);
  }

  const byTypeLevel = [...groups.values()].map((g) => ({
    type: g.type,
    level: g.level,
    ...tally(g.a, g.n, g.c),
  }));
  return { sections, byTypeLevel, wrongItems };
}

export const MIN_VALID_SIMULATIONS = 3;

export interface SessionSectionInput {
  type: string;
  level: number;
  allocated: number;
  correct: number;
  answered: number;
}

export interface SessionInput {
  sessionId: string;
  mode: string;
  status: string;
  disqualified: string[];
  closedPositions: number;
  sections: SessionSectionInput[];
}

export interface Counts {
  allocated: number;
  correct: number;
  answered: number;
}

export interface ReadinessSummary {
  validCount: number;
  enoughData: boolean;
  byType: Record<string, Counts>;
  byTypeLevel: { type: string; level: number; allocated: number; correct: number; answered: number }[];
  invalid: { sessionId: string; reasons: string[] }[];
}

export function readinessSummary(sessions: readonly SessionInput[]): ReadinessSummary {
  const byType: Record<string, Counts> = {};
  const tl = new Map<string, { type: string; level: number } & Counts>();
  const invalid: { sessionId: string; reasons: string[] }[] = [];
  let validCount = 0;

  for (const s of sessions) {
    if (readinessValid(s)) {
      validCount++;
      for (const sec of s.sections) {
        const t = (byType[sec.type] ??= { allocated: 0, correct: 0, answered: 0 });
        t.allocated += sec.allocated;
        t.correct += sec.correct;
        t.answered += sec.answered;
        const key = `${sec.type}|${sec.level}`;
        const g = tl.get(key) ?? { type: sec.type, level: sec.level, allocated: 0, correct: 0, answered: 0 };
        g.allocated += sec.allocated;
        g.correct += sec.correct;
        g.answered += sec.answered;
        tl.set(key, g);
      }
    } else {
      const reasons = [...s.disqualified];
      if (s.mode !== "readiness") reasons.push("practice_mode");
      if (s.status !== "finished") reasons.push("not_finished");
      if (s.closedPositions !== 6) reasons.push("incomplete");
      invalid.push({ sessionId: s.sessionId, reasons: [...new Set(reasons)] });
    }
  }

  return {
    validCount,
    enoughData: validCount >= MIN_VALID_SIMULATIONS,
    byType,
    byTypeLevel: [...tl.values()],
    invalid,
  };
}

export function formatRatio(r: Ratio | null): string | null {
  if (!r || r.den === 0) return null;
  return `${r.num}/${r.den}`;
}
