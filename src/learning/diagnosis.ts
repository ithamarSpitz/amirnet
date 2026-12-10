import type { Exercise, Skill } from "../content/exercise";
import type { Confidence } from "../core/fsrs";

export const DIAGNOSIS_MIN_ITEMS = 5;

export const DIAGNOSIS_SKILLS: Skill[] = [
  "vocabulary",
  "grammar",
  "sentence_completion",
  "reading",
  "restatement",
];

export type DiagnosisResult = {
  skill: Skill;
  outcome: "correct" | "incorrect";
  confidence: Confidence | null;
  aided: boolean;
};

export type SkillSummary = {
  answered: number;
  knownIndependently: number;
  status: "measured" | "not_measured";
};

/** The first exercise of each family, in input order. */
export function diagnosisItems(exercises: Exercise[]): Exercise[] {
  const seen = new Set<string>();
  const items: Exercise[] = [];
  for (const ex of exercises) {
    if (seen.has(ex.familyId)) continue;
    seen.add(ex.familyId);
    items.push(ex);
  }
  return items;
}

export function summarizeDiagnosis(results: DiagnosisResult[]): Record<Skill, SkillSummary> {
  const summary = {} as Record<Skill, SkillSummary>;
  for (const skill of DIAGNOSIS_SKILLS) {
    summary[skill] = { answered: 0, knownIndependently: 0, status: "not_measured" };
  }
  for (const r of results) {
    const s = summary[r.skill];
    s.answered += 1;
    if (r.outcome === "correct" && !r.aided && r.confidence !== "guessed") s.knownIndependently += 1;
  }
  for (const skill of DIAGNOSIS_SKILLS) {
    if (summary[skill].answered >= DIAGNOSIS_MIN_ITEMS) summary[skill].status = "measured";
  }
  return summary;
}
