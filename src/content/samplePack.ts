import { exerciseProblems } from "../core/grading";
import type { Exercise } from "./exercise";
import { shownGrammarProblems, type GrammarRule } from "./grammar";
import mainJson from "../../content/samples/switzerland.json";
import heJson from "../../content/samples/he/switzerland.json";

type MainFile = {
  packId: string;
  countryId: string;
  senses: { id: string; lemma: string; pos: string; example: string }[];
  rules: { id: string; senseIds: string[]; exerciseIds: string[] }[];
  stations: { id: string; exerciseIds: string[] }[];
  exercises: Exercise[];
};

type HebrewFile = {
  glosses: Record<string, string>;
  rules: Record<string, { title: string; body: string }>;
  stations: Record<string, string>;
  explanations: Record<string, string[]>;
};

export type SamplePack = {
  packId: string;
  countryId: string;
  senses: { id: string; lemma: string; pos: string; example: string; gloss: string }[];
  rules: { id: string; senseIds: string[]; exerciseIds: string[]; title: string; body: string }[];
  stations: { id: string; exerciseIds: string[]; title: string }[];
  exercises: Exercise[];
  explanations: Record<string, string[]>;
  grammarRules?: GrammarRule[];
  grammarExercises?: Exercise[];
};

export function loadSamplePack(): SamplePack {
  const main = mainJson as unknown as MainFile;
  const he = heJson as HebrewFile;
  return {
    packId: main.packId,
    countryId: main.countryId,
    senses: main.senses.map((s) => ({ ...s, gloss: he.glosses[s.id] ?? "" })),
    rules: main.rules.map((r) => ({
      ...r,
      title: he.rules[r.id]?.title ?? "",
      body: he.rules[r.id]?.body ?? "",
    })),
    stations: main.stations.map((s) => ({ ...s, title: he.stations[s.id] ?? "" })),
    exercises: main.exercises,
    explanations: he.explanations,
  };
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

export function packProblems(pack: SamplePack): string[] {
  const problems: string[] = [];
  const groups: [string, string[]][] = [
    ["sense", pack.senses.map((s) => s.id)],
    ["exercise", pack.exercises.map((e) => e.id)],
    ["station", pack.stations.map((s) => s.id)],
    ["rule", pack.rules.map((r) => r.id)],
  ];
  for (const [label, ids] of groups) {
    for (const id of duplicates(ids)) problems.push(`Duplicate ${label} id "${id}".`);
  }

  const senseIds = new Set(pack.senses.map((s) => s.id));
  const exerciseIds = new Set(pack.exercises.map((e) => e.id));

  for (const ex of pack.exercises) {
    for (const p of exerciseProblems(ex)) problems.push(`Exercise "${ex.id}": ${p}`);
    for (const sid of ex.senseIds) {
      if (!senseIds.has(sid)) problems.push(`Exercise "${ex.id}" names unknown sense "${sid}".`);
    }
    if (ex.kind === "choice") {
      const list = pack.explanations[ex.id];
      if (list === undefined) {
        problems.push(`Missing explanations for exercise "${ex.id}".`);
      } else if (list.length !== ex.options.length) {
        problems.push(
          `Exercise "${ex.id}" has ${list.length} explanations for ${ex.options.length} options.`,
        );
      } else {
        list.forEach((text, i) => {
          if (text.trim() === "") problems.push(`Missing explanation for option ${i} of exercise "${ex.id}".`);
        });
      }
    }
  }

  for (const s of pack.senses) {
    if (s.gloss.trim() === "") problems.push(`Missing gloss for sense "${s.id}".`);
    const own = pack.exercises.filter((e) => e.senseIds.includes(s.id));
    if (new Set(own.map((e) => e.familyId)).size < 3) {
      problems.push(`Sense "${s.id}" has fewer than three exercise families.`);
    }
    for (const type of ["recall", "comprehension"] as const) {
      if (!own.some((e) => e.evidenceType === type)) {
        problems.push(`Sense "${s.id}" has no ${type} exercise.`);
      }
    }
  }

  for (const r of pack.rules) {
    if (r.title.trim() === "" || r.body.trim() === "") problems.push(`Missing text for rule "${r.id}".`);
    for (const sid of r.senseIds) {
      if (!senseIds.has(sid)) problems.push(`Rule "${r.id}" names unknown sense "${sid}".`);
    }
    for (const eid of r.exerciseIds) {
      if (!exerciseIds.has(eid)) problems.push(`Rule "${r.id}" names unknown exercise "${eid}".`);
    }
  }
  for (const s of pack.stations) {
    if (s.title.trim() === "") problems.push(`Missing title for station "${s.id}".`);
    for (const eid of s.exerciseIds) {
      if (!exerciseIds.has(eid)) problems.push(`Station "${s.id}" names unknown exercise "${eid}".`);
    }
  }
  problems.push(
    ...shownGrammarProblems(
      pack.grammarRules ?? [],
      pack.grammarExercises ?? [],
      pack.explanations,
    ),
  );
  return problems;
}
