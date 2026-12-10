import profileJson from "../../content/exam-profiles/amirnet-2026-12.json";

export type SectionType =
  | "sentence_completion"
  | "reading"
  | "restatement"
  | "lecture_conversation"
  | "listening_continuation"
  | "word_formation"
  | "grammar_in_context";

export interface CoreSection {
  position: number;
  type: SectionType;
  questions: number;
  minutes: number;
}

export interface ExperimentalType {
  type: SectionType;
  questions: number;
  minutes: number;
}

export interface ExamProfile {
  id: string;
  version: number;
  effectiveFrom: string;
  sources: string[];
  core: CoreSection[];
  tail: {
    experimental: {
      count: number;
      sameTypeAllowed: boolean;
      types: ExperimentalType[];
    };
    writing: { minutes: number; minWords: number; maxWords: number };
  };
}

export const DEFAULT_PROFILE: ExamProfile = profileJson as ExamProfile;

const EXPECTED_CORE: Record<number, Omit<CoreSection, "position">> = {
  1: { type: "sentence_completion", questions: 4, minutes: 4 },
  2: { type: "sentence_completion", questions: 4, minutes: 4 },
  3: { type: "reading", questions: 5, minutes: 15 },
  4: { type: "restatement", questions: 3, minutes: 6 },
  5: { type: "restatement", questions: 3, minutes: 6 },
  6: { type: "sentence_completion", questions: 4, minutes: 4 },
};

const EXPECTED_EXPERIMENTAL: ExperimentalType[] = [
  { type: "lecture_conversation", questions: 5, minutes: 7 },
  { type: "listening_continuation", questions: 4, minutes: 4 },
  { type: "word_formation", questions: 4, minutes: 3 },
  { type: "grammar_in_context", questions: 4, minutes: 4 },
];

export function coreTotals(p: ExamProfile): { questions: number; minutes: number } {
  return p.core.reduce(
    (t, s) => ({ questions: t.questions + s.questions, minutes: t.minutes + s.minutes }),
    { questions: 0, minutes: 0 },
  );
}

export function validateExamProfile(p: ExamProfile): string[] {
  const errors: string[] = [];

  if (!Number.isInteger(p.version) || p.version <= 0) {
    errors.push("version must be a positive integer");
  }

  const positions = p.core.map((s) => s.position).sort((a, b) => a - b);
  if (positions.length !== 6 || positions.some((pos, i) => pos !== i + 1)) {
    errors.push(
      `core positions must be exactly 1-6, each once (found: ${positions.join(", ") || "none"})`,
    );
  }

  const totals = coreTotals(p);
  if (totals.questions !== 23) {
    errors.push(`core question total must be 23 (found ${totals.questions})`);
  }
  if (totals.minutes !== 39) {
    errors.push(`core minutes total must be 39 (found ${totals.minutes})`);
  }

  for (const s of p.core) {
    const exp = EXPECTED_CORE[s.position];
    if (!exp) continue;
    if (s.type !== exp.type) {
      errors.push(`core position ${s.position} must be type ${exp.type} (found ${s.type})`);
    }
    if (s.questions !== exp.questions) {
      errors.push(
        `core position ${s.position} must have ${exp.questions} questions (found ${s.questions})`,
      );
    }
    if (s.minutes !== exp.minutes) {
      errors.push(`core position ${s.position} must be ${exp.minutes} minutes (found ${s.minutes})`);
    }
  }

  const ex = p.tail.experimental;
  if (ex.sameTypeAllowed !== true) {
    errors.push("experimental sameTypeAllowed must be true");
  }
  if (ex.count !== 2) {
    errors.push(`experimental count must be 2 (found ${ex.count})`);
  }
  for (const exp of EXPECTED_EXPERIMENTAL) {
    const matches = ex.types.filter((x) => x.type === exp.type);
    if (matches.length === 0) {
      errors.push(`experimental types must include ${exp.type}`);
      continue;
    }
    if (matches.length > 1) {
      errors.push(`experimental type ${exp.type} must be defined exactly once`);
    }
    for (const m of matches) {
      if (m.questions !== exp.questions) {
        errors.push(
          `experimental type ${exp.type} must have ${exp.questions} questions (found ${m.questions})`,
        );
      }
      if (m.minutes !== exp.minutes) {
        errors.push(
          `experimental type ${exp.type} must be ${exp.minutes} minutes (found ${m.minutes})`,
        );
      }
    }
  }
  for (const x of ex.types) {
    if (!EXPECTED_EXPERIMENTAL.some((e) => e.type === x.type)) {
      errors.push(`experimental types must not include ${x.type}`);
    }
  }

  const w = p.tail.writing;
  if (w.minutes !== 12) {
    errors.push(`writing minutes must be 12 (found ${w.minutes})`);
  }
  if (w.minWords !== 90 || w.maxWords !== 120) {
    errors.push(`writing words must be 90-120 (found ${w.minWords}-${w.maxWords})`);
  }

  return errors;
}
