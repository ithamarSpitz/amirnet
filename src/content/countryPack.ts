import type { Exercise } from "./exercise";
import {
  applyGrammarReviewExclusions,
  grammarUnitProblems,
  type GrammarUnitFile,
  type HebrewGrammarFile,
} from "./grammar";
import { packProblems, type SamplePack } from "./samplePack";
import ngslRaw from "../../content/sources/ngsl-1.2-stats.csv?raw";
import nawlRaw from "../../content/sources/nawl-1.2-stats.csv?raw";

const REVIEW_STATUSES = new Set(["pending_cross_provider", "passed", "rejected"]);

type ReviewStatus = "pending_cross_provider" | "passed" | "rejected";

type BatchFile = {
  batchId: string;
  countryId: string;
  version: number;
  review_status: ReviewStatus;
  source: { list: "NGSL 1.2" | "NAWL 1.2"; ranks: [number, number] };
  coverage: (
    | { rank: number; lemma: string; status: "included"; senseIds: string[] }
    | { rank: number; lemma: string; status: "excluded"; reason: string }
  )[];
  senses: { id: string; lemma: string; pos: string; example: string }[];
  rules: { id: string; senseIds: string[]; exerciseIds: string[] }[];
  exercises: Exercise[];
  /** DEC-32: items held back by the cross-provider review, with the finding that holds them. */
  excluded_by_review?: { id: string; finding: string }[];
};

/**
 * DEC-32: drop exercises with an open review finding, then hide every sense that no longer
 * meets the minimum (three families, a recall and a comprehension exercise), together with
 * exercises and rules that name a hidden sense. Repeats until nothing changes.
 */
export function applyReviewExclusions(batch: BatchFile): BatchFile {
  const excluded = new Set((batch.excluded_by_review ?? []).map((e) => e.id));
  let exercises = batch.exercises.filter((e) => !excluded.has(e.id));
  let senses = batch.senses;
  for (;;) {
    const keep = senses.filter((sense) => {
      const own = exercises.filter((e) => e.senseIds.includes(sense.id));
      return (
        new Set(own.map((e) => e.familyId)).size >= 3 &&
        own.some((e) => e.evidenceType === "recall") &&
        own.some((e) => e.evidenceType === "comprehension")
      );
    });
    const visible = new Set(keep.map((sense) => sense.id));
    const nextExercises = exercises.filter((e) => e.senseIds.every((id) => visible.has(id)));
    if (keep.length === senses.length && nextExercises.length === exercises.length) break;
    senses = keep;
    exercises = nextExercises;
  }
  const senseIds = new Set(senses.map((sense) => sense.id));
  const exerciseIds = new Set(exercises.map((e) => e.id));
  const rules = batch.rules
    .filter((r) => r.senseIds.every((id) => senseIds.has(id)))
    .map((r) => ({ ...r, exerciseIds: r.exerciseIds.filter((id) => exerciseIds.has(id)) }))
    .filter((r) => r.exerciseIds.length > 0);
  return { ...batch, senses, exercises, rules };
}

type HebrewBatchFile = {
  title: string;
  glosses: Record<string, string>;
  rules: Record<string, { title: string; body: string }>;
  explanations: Record<string, string[]>;
};

type StoryFile = {
  countryId: string;
  version: number;
  review_status: ReviewStatus;
  opening: string;
  chapters: {
    id: string;
    batchIds: string[];
    passage: string;
    stations: { id: string; exerciseIds: string[] }[];
  }[];
  summary: string;
};

type HebrewStoryFile = {
  chapters: Record<string, string>;
  stations: Record<string, string>;
};

export type CountryPackFiles = {
  batches: Record<string, unknown>;
  hebrew: Record<string, unknown>;
  stories: Record<string, unknown>;
  grammar?: Record<string, unknown>;
  sources: Record<"NGSL 1.2" | "NAWL 1.2", string>;
};

const repositoryFiles: CountryPackFiles = {
  batches: import.meta.glob("../../content/countries/*/batches/*.json", {
    eager: true,
    import: "default",
  }),
  hebrew: import.meta.glob("../../content/countries/*/he/*.json", {
    eager: true,
    import: "default",
  }),
  stories: import.meta.glob("../../content/countries/*/story.json", {
    eager: true,
    import: "default",
  }),
  grammar: import.meta.glob("../../content/countries/*/grammar/*.json", {
    eager: true,
    import: "default",
  }),
  sources: { "NGSL 1.2": ngslRaw, "NAWL 1.2": nawlRaw },
};

function pathParts(path: string): { countryId: string; fileId: string } | null {
  const match = path.match(/\/countries\/([^/]+)\/(?:batches\/|grammar\/|he\/)?([^/]+)\.json$/);
  return match?.[1] && match[2] ? { countryId: match[1], fileId: match[2] } : null;
}

function entriesForCountry<T>(files: Record<string, unknown>, countryId: string): [string, T][] {
  return Object.entries(files)
    .filter(([path]) => pathParts(path)?.countryId === countryId)
    .map(([path, value]) => [path, value as T]);
}

function hebrewFile<T>(files: CountryPackFiles, countryId: string, fileId: string): T | undefined {
  return entriesForCountry<T>(files.hebrew, countryId).find(
    ([path]) => pathParts(path)?.fileId === fileId,
  )?.[1];
}

function storyFile(files: CountryPackFiles, countryId: string): StoryFile | undefined {
  return entriesForCountry<StoryFile>(files.stories, countryId)[0]?.[1];
}

function batchesForCountry(files: CountryPackFiles, countryId: string): [string, BatchFile][] {
  return entriesForCountry<BatchFile>(files.batches, countryId);
}

function grammarForCountry(files: CountryPackFiles, countryId: string): [string, GrammarUnitFile][] {
  return entriesForCountry<GrammarUnitFile>(files.grammar ?? {}, countryId).sort(
    ([, a], [, b]) => a.stage - b.stage || a.unitId.localeCompare(b.unitId),
  );
}

/** Batches as the app shows them: review exclusions applied (DEC-32). */
function shownBatches(files: CountryPackFiles, countryId: string): [string, BatchFile][] {
  return batchesForCountry(files, countryId).map(([path, batch]) => [
    path,
    applyReviewExclusions(batch),
  ]);
}

export function loadCountryPackFromFiles(
  files: CountryPackFiles,
  countryId: string,
  { includePending }: { includePending: boolean },
): SamplePack | null {
  const batches = shownBatches(files, countryId).filter(
    ([, batch]) => includePending || batch.review_status === "passed",
  );
  const grammarUnits = grammarForCountry(files, countryId)
    .filter(
      ([, unit]) =>
        unit.review_status === "passed" ||
        (includePending && unit.review_status === "pending_cross_provider"),
    )
    .map(([path, unit]) => [path, applyGrammarReviewExclusions(unit)] as const);
  if (batches.length === 0 && grammarUnits.length === 0) return null;

  const visibleExerciseIds = new Set(batches.flatMap(([, batch]) => batch.exercises.map((e) => e.id)));
  // A story shows only once it passed review too (DEC-30); otherwise each batch gets a station.
  const storyCandidate = storyFile(files, countryId);
  const story =
    storyCandidate && (includePending || storyCandidate.review_status === "passed")
      ? storyCandidate
      : undefined;
  const storyHebrew = hebrewFile<HebrewStoryFile>(files, countryId, "story");
  const stations: SamplePack["stations"] = [];

  for (const chapter of story?.chapters ?? []) {
    for (const station of chapter.stations) {
      const exerciseIds = station.exerciseIds.filter((id) => visibleExerciseIds.has(id));
      if (exerciseIds.length > 0) {
        stations.push({ id: station.id, exerciseIds, title: storyHebrew?.stations[station.id] ?? "" });
      }
    }
  }

  const assignedExerciseIds = new Set(stations.flatMap((station) => station.exerciseIds));
  for (const [path, batch] of batches) {
    if (!batch.exercises.some((exercise) => assignedExerciseIds.has(exercise.id))) {
      const fileId = pathParts(path)?.fileId ?? batch.batchId;
      const he = hebrewFile<HebrewBatchFile>(files, countryId, fileId);
      stations.push({
        id: batch.batchId,
        exerciseIds: batch.exercises.map((exercise) => exercise.id),
        title: he?.title ?? "",
      });
    }
  }

  const grammarRules = grammarUnits.flatMap(([path, unit]) => {
    const fileId = pathParts(path)?.fileId ?? unit.unitId;
    const he = hebrewFile<HebrewGrammarFile>(files, countryId, fileId);
    return unit.rules.map((rule) => ({
      ...rule,
      unitId: unit.unitId,
      stage: unit.stage,
      title: he?.rules[rule.id]?.title ?? "",
      body: he?.rules[rule.id]?.body ?? "",
      exerciseIds: unit.exercises
        .filter((exercise) => exercise.senseIds[0] === `rule:${rule.id}`)
        .map((exercise) => exercise.id),
    }));
  });
  const grammarExercises = grammarUnits.flatMap(([, unit]) => unit.exercises);

  return {
    packId: `country-${countryId}`,
    countryId,
    senses: batches.flatMap(([path, batch]) => {
      const fileId = pathParts(path)?.fileId ?? batch.batchId;
      const he = hebrewFile<HebrewBatchFile>(files, countryId, fileId);
      return batch.senses.map((sense) => ({ ...sense, gloss: he?.glosses[sense.id] ?? "" }));
    }),
    rules: batches.flatMap(([path, batch]) => {
      const fileId = pathParts(path)?.fileId ?? batch.batchId;
      const he = hebrewFile<HebrewBatchFile>(files, countryId, fileId);
      return batch.rules.map((rule) => ({
        ...rule,
        title: he?.rules[rule.id]?.title ?? "",
        body: he?.rules[rule.id]?.body ?? "",
      }));
    }),
    stations,
    exercises: batches.flatMap(([, batch]) => batch.exercises),
    explanations: Object.assign(
      {},
      ...batches.map(([path, batch]) => {
        const fileId = pathParts(path)?.fileId ?? batch.batchId;
        return hebrewFile<HebrewBatchFile>(files, countryId, fileId)?.explanations ?? {};
      }),
      ...grammarUnits.map(([path, unit]) => {
        const fileId = pathParts(path)?.fileId ?? unit.unitId;
        return hebrewFile<HebrewGrammarFile>(files, countryId, fileId)?.explanations ?? {};
      }),
    ) as Record<string, string[]>,
    grammarRules,
    grammarExercises,
  };
}

export function loadCountryPack(
  countryId: string,
  options: { includePending: boolean },
): SamplePack | null {
  return loadCountryPackFromFiles(repositoryFiles, countryId, options);
}

function csvLemmas(raw: string): Map<number, string> {
  const result = new Map<number, string>();
  for (const line of raw.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1)) {
    if (line.trim() === "") continue;
    const [lemma, rankText] = line.split(",");
    const rank = Number(rankText);
    if (lemma !== undefined && Number.isInteger(rank)) result.set(rank, lemma);
  }
  return result;
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const duplicate = new Set<string>();
  for (const id of ids) (seen.has(id) ? duplicate : seen).add(id);
  return [...duplicate];
}

export function countryPackProblemsFromFiles(files: CountryPackFiles, countryId: string): string[] {
  const problems: string[] = [];
  const batches = batchesForCountry(files, countryId);
  const grammarUnits = grammarForCountry(files, countryId);
  const storyEntry = entriesForCountry<StoryFile>(files.stories, countryId)[0];
  const story = storyEntry?.[1];

  for (const [path, batch] of batches) {
    const fileId = pathParts(path)?.fileId ?? batch.batchId;
    if (!REVIEW_STATUSES.has(batch.review_status)) {
      problems.push(`Batch "${batch.batchId}" has invalid review_status "${batch.review_status}".`);
    }
    if (batch.batchId === "story") problems.push('Batch id "story" is reserved.');
    if (batch.countryId !== countryId) {
      problems.push(`Batch "${batch.batchId}" countryId does not match folder "${countryId}".`);
    }
    if (!Number.isInteger(batch.version) || batch.version <= 0) {
      problems.push(`Batch "${batch.batchId}" version must be a positive integer.`);
    }
    if (!hebrewFile<HebrewBatchFile>(files, countryId, fileId)) {
      problems.push(`Batch "${batch.batchId}" is missing its Hebrew partner.`);
    }

    const exerciseIdSet = new Set(batch.exercises.map((e) => e.id));
    for (const ex of batch.excluded_by_review ?? []) {
      if (!exerciseIdSet.has(ex.id)) {
        problems.push(`Batch "${batch.batchId}" excludes unknown exercise "${ex.id}".`);
      }
      if (typeof ex.finding !== "string" || ex.finding.trim() === "") {
        problems.push(`Batch "${batch.batchId}" excludes "${ex.id}" without a finding.`);
      }
    }
    const [first, last] = batch.source.ranks;
    const counts = new Map<number, number>();
    for (const item of batch.coverage) counts.set(item.rank, (counts.get(item.rank) ?? 0) + 1);
    for (let rank = first; rank <= last; rank += 1) {
      const count = counts.get(rank) ?? 0;
      if (count === 0) problems.push(`Batch "${batch.batchId}" coverage is missing rank ${rank}.`);
      if (count > 1) problems.push(`Batch "${batch.batchId}" coverage duplicates rank ${rank}.`);
    }
    for (const item of batch.coverage) {
      if (item.rank < first || item.rank > last) {
        problems.push(`Batch "${batch.batchId}" coverage has rank ${item.rank} outside its source range.`);
      }
      const expected = csvLemmas(files.sources[batch.source.list]).get(item.rank);
      if (expected === undefined || item.lemma !== expected) {
        problems.push(
          `Batch "${batch.batchId}" rank ${item.rank} lemma "${item.lemma}" does not match the source CSV.`,
        );
      }
      const status: unknown = (item as { status?: unknown }).status;
      if (status !== "included" && status !== "excluded") {
        problems.push(`Batch "${batch.batchId}" rank ${item.rank} has an unknown status.`);
        continue;
      }
      if (item.status === "included" && (!Array.isArray(item.senseIds) || item.senseIds.length === 0)) {
        problems.push(`Batch "${batch.batchId}" rank ${item.rank} is included with no sense ids.`);
      }
      if (item.status === "excluded" && !(typeof item.reason === "string" && item.reason.trim() !== "")) {
        problems.push(`Batch "${batch.batchId}" rank ${item.rank} is excluded with no reason.`);
      }
      if (item.status === "included" && Array.isArray(item.senseIds)) {
        const senseIds = new Set(batch.senses.map((sense) => sense.id));
        for (const senseId of item.senseIds) {
          if (!senseIds.has(senseId)) {
            problems.push(`Batch "${batch.batchId}" coverage names unknown sense "${senseId}".`);
          }
        }
      }
    }
  }

  for (const [path, unit] of grammarUnits) {
    const fileId = pathParts(path)?.fileId ?? unit.unitId;
    if (fileId !== unit.unitId) {
      problems.push(`Grammar unit "${unit.unitId}" does not match file name "${fileId}".`);
    }
    problems.push(
      ...grammarUnitProblems(
        unit,
        hebrewFile<HebrewGrammarFile>(files, countryId, fileId),
        countryId,
      ),
    );
  }

  if (story) {
    if (!REVIEW_STATUSES.has(story.review_status)) {
      problems.push(`Story has invalid review_status "${story.review_status}".`);
    }
    if (story.countryId !== countryId) problems.push(`Story countryId does not match folder "${countryId}".`);
    if (!Number.isInteger(story.version) || story.version <= 0) {
      problems.push("Story version must be a positive integer.");
    }
    const batchIds = new Set(batches.map(([, batch]) => batch.batchId));
    const exerciseIds = new Set(batches.flatMap(([, batch]) => batch.exercises.map((exercise) => exercise.id)));
    for (const chapter of story.chapters) {
      for (const batchId of chapter.batchIds) {
        if (!batchIds.has(batchId)) problems.push(`Story names unknown batch "${batchId}".`);
      }
      for (const station of chapter.stations) {
        for (const exerciseId of station.exerciseIds) {
          if (!exerciseIds.has(exerciseId)) {
            problems.push(`Story station "${station.id}" names unknown exercise "${exerciseId}".`);
          }
        }
      }
    }
  }

  const idGroups: [string, string[]][] = [
    ["batch", batches.map(([, batch]) => batch.batchId)],
    ["sense", batches.flatMap(([, batch]) => batch.senses.map((sense) => sense.id))],
    ["rule", batches.flatMap(([, batch]) => batch.rules.map((rule) => rule.id))],
    ["exercise", batches.flatMap(([, batch]) => batch.exercises.map((exercise) => exercise.id))],
  ];
  for (const [kind, ids] of idGroups) {
    for (const id of duplicates(ids)) problems.push(`Duplicate ${kind} id "${id}" across batches.`);
  }

  const grammarIdGroups: [string, string[]][] = [
    ["grammar unit", grammarUnits.map(([, unit]) => unit.unitId)],
    ["grammar rule", grammarUnits.flatMap(([, unit]) => unit.rules.map(({ id }) => id))],
    ["grammar exercise", grammarUnits.flatMap(([, unit]) => unit.exercises.map(({ id }) => id))],
  ];
  for (const [kind, ids] of grammarIdGroups) {
    for (const id of duplicates(ids)) problems.push(`Duplicate ${kind} id "${id}" across country.`);
  }
  const batchIdentityIds = new Set([
    ...batches.map(([, batch]) => batch.batchId),
    ...batches.flatMap(([, batch]) => batch.exercises.map(({ id }) => id)),
  ]);
  const allGrammarIds = grammarIdGroups.flatMap(([, ids]) => ids);
  for (const id of new Set(allGrammarIds.filter((value) => batchIdentityIds.has(value)))) {
    problems.push(`Grammar id "${id}" collides with a batch or vocabulary exercise id.`);
  }
  for (const id of duplicates(allGrammarIds)) {
    problems.push(`Grammar id "${id}" is reused by more than one grammar item.`);
  }

  const pack = loadCountryPackFromFiles(files, countryId, { includePending: true });
  if (pack) problems.push(...packProblems(pack));
  // The pack the app really shows (reviewed content only) must stand on its own too.
  const shown = loadCountryPackFromFiles(files, countryId, { includePending: false });
  if (shown) problems.push(...packProblems(shown).map((p) => `Reviewed-only pack: ${p}`));
  return problems;
}

export function countryPackProblems(countryId: string): string[] {
  return countryPackProblemsFromFiles(repositoryFiles, countryId);
}
