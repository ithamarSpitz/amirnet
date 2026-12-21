import { exerciseProblems } from "../core/grading";
import type { Exercise } from "./exercise";

export type GrammarUnitFile = {
  unitId: string;
  countryId: string;
  version: number;
  review_status: "pending_cross_provider" | "passed" | "rejected";
  stage: number;
  rules: { id: string; examples: [string, string] }[];
  exercises: Exercise[];
  excluded_by_review?: { id: string; finding: string }[];
};

export type HebrewGrammarFile = {
  title: string;
  rules: Record<string, { title: string; body: string }>;
  explanations: Record<string, string[]>;
};

export type GrammarRule = {
  id: string;
  unitId: string;
  stage: number;
  title: string;
  body: string;
  examples: [string, string];
  exerciseIds: string[];
};

const REVIEW_STATUSES = new Set(["pending_cross_provider", "passed", "rejected"]);
const UNIT_ID = /^[a-z]{2}-g\d{2}$/;
const RULE_ID = /^[a-z]{2}-g\d{2}-[a-z]+(?:-[a-z]+)*$/;

function exercisesForRule(unit: GrammarUnitFile, ruleId: string): Exercise[] {
  return unit.exercises.filter(
    (exercise) => exercise.senseIds.length === 1 && exercise.senseIds[0] === `rule:${ruleId}`,
  );
}

function isChoiceComprehension(exercise: Exercise): boolean {
  return exercise.kind === "choice" && exercise.evidenceType === "comprehension";
}

function isTypedRecall(exercise: Exercise): boolean {
  return exercise.kind === "typed" && exercise.evidenceType === "recall";
}

/** Apply DEC-32 to a grammar unit without changing the source object. */
export function applyGrammarReviewExclusions(unit: GrammarUnitFile): GrammarUnitFile {
  const excluded = new Set((unit.excluded_by_review ?? []).map(({ id }) => id));
  const exercises = unit.exercises.filter((exercise) => !excluded.has(exercise.id));
  const rules = unit.rules.filter((rule) => {
    const own = exercisesForRule({ ...unit, exercises }, rule.id);
    return (
      new Set(own.map((exercise) => exercise.familyId)).size >= 5 &&
      own.filter(isChoiceComprehension).length >= 2 &&
      own.some(isTypedRecall)
    );
  });
  const visibleRuleIds = new Set(rules.map(({ id }) => `rule:${id}`));
  return {
    ...unit,
    rules,
    exercises: exercises.filter(
      (exercise) => exercise.senseIds.length === 1 && visibleRuleIds.has(exercise.senseIds[0] ?? ""),
    ),
  };
}

/** Validate the authored (pre-review-filter) grammar unit and its Hebrew partner. */
export function grammarUnitProblems(
  unit: GrammarUnitFile,
  hebrew: HebrewGrammarFile | undefined,
  countryId: string,
): string[] {
  const problems: string[] = [];
  const label = `Grammar unit "${unit.unitId}"`;

  if (!UNIT_ID.test(unit.unitId)) problems.push(`${label} has an invalid unit id.`);
  if (!REVIEW_STATUSES.has(unit.review_status)) {
    problems.push(`${label} has invalid review_status "${unit.review_status}".`);
  }
  if (unit.countryId !== countryId) {
    problems.push(`${label} countryId does not match folder "${countryId}".`);
  }
  if (!Number.isInteger(unit.version) || unit.version <= 0) {
    problems.push(`${label} version must be a positive integer.`);
  }
  if (!Number.isInteger(unit.stage) || unit.stage <= 0) {
    problems.push(`${label} stage must be a positive integer.`);
  }
  if (!hebrew) {
    problems.push(`${label} is missing its Hebrew partner.`);
  } else if (typeof hebrew.title !== "string" || hebrew.title.trim() === "") {
    problems.push(`${label} has an empty Hebrew title.`);
  }

  const ruleIds = new Set(unit.rules.map(({ id }) => id));
  const exerciseIds = new Set(unit.exercises.map(({ id }) => id));
  for (const excluded of unit.excluded_by_review ?? []) {
    if (!exerciseIds.has(excluded.id)) {
      problems.push(`${label} excludes unknown exercise "${excluded.id}".`);
    }
    if (typeof excluded.finding !== "string" || excluded.finding.trim() === "") {
      problems.push(`${label} excludes "${excluded.id}" without a finding.`);
    }
  }

  for (const rule of unit.rules) {
    if (!RULE_ID.test(rule.id) || !rule.id.startsWith(`${unit.unitId}-`)) {
      problems.push(`Grammar rule "${rule.id}" has an invalid id for unit "${unit.unitId}".`);
    }
    if (
      !Array.isArray(rule.examples) ||
      rule.examples.length !== 2 ||
      rule.examples.some((example) => typeof example !== "string" || example.trim() === "")
    ) {
      problems.push(`Grammar rule "${rule.id}" must have exactly two non-empty examples.`);
    }
    const text = hebrew?.rules?.[rule.id];
    if (
      !text ||
      typeof text.title !== "string" ||
      text.title.trim() === "" ||
      typeof text.body !== "string" ||
      text.body.trim() === ""
    ) {
      problems.push(`Grammar rule "${rule.id}" is missing Hebrew title or body.`);
    }

    const own = exercisesForRule(unit, rule.id);
    const families = new Set(own.map((exercise) => exercise.familyId));
    if (families.size < 6) {
      problems.push(`Grammar rule "${rule.id}" has fewer than six exercise families.`);
    }
    if (families.size !== own.length) {
      problems.push(`Grammar rule "${rule.id}" must have one exercise per family.`);
    }
    if (own.filter(isTypedRecall).length < 2) {
      problems.push(`Grammar rule "${rule.id}" has fewer than two typed recalls.`);
    }
    if (own.filter(isChoiceComprehension).length < 3) {
      problems.push(`Grammar rule "${rule.id}" has fewer than three choice comprehensions.`);
    }
  }

  for (const exercise of unit.exercises) {
    const target = exercise.senseIds[0];
    const ruleId = target?.startsWith("rule:") ? target.slice(5) : "";
    if (
      exercise.skill !== "grammar" ||
      exercise.senseIds.length !== 1 ||
      !target?.startsWith("rule:") ||
      !ruleIds.has(ruleId)
    ) {
      problems.push(
        `Grammar exercise "${exercise.id}" must name exactly one rule of its unit and use skill grammar.`,
      );
    }
    if (!ruleId || !new RegExp(`^${escapeRegExp(ruleId)}-\\d+$`).test(exercise.id)) {
      problems.push(`Grammar exercise "${exercise.id}" has an invalid id for rule "${ruleId}".`);
    }
    if (!ruleId || !new RegExp(`^${escapeRegExp(ruleId)}-f\\d+$`).test(exercise.familyId)) {
      problems.push(`Grammar exercise "${exercise.id}" has an invalid family id.`);
    }
    if (
      (exercise.kind === "choice" && !["cafe", "archive"].includes(exercise.template)) ||
      (exercise.kind === "typed" && exercise.template !== "word_factory") ||
      (exercise.kind !== "choice" && exercise.kind !== "typed")
    ) {
      problems.push(`Grammar exercise "${exercise.id}" has an invalid template for its kind.`);
    }
    if (
      (exercise.kind === "choice" && exercise.evidenceType !== "comprehension") ||
      (exercise.kind === "typed" && exercise.evidenceType !== "recall")
    ) {
      problems.push(`Grammar exercise "${exercise.id}" has an invalid evidence type for its kind.`);
    }
    for (const problem of exerciseProblems(exercise)) {
      problems.push(`Grammar exercise "${exercise.id}": ${problem}`);
    }
    if (exercise.kind === "choice") {
      const explanations = hebrew?.explanations?.[exercise.id];
      if (!explanations || explanations.length !== exercise.options.length) {
        problems.push(`Grammar exercise "${exercise.id}" needs one explanation per option.`);
      } else if (explanations.some((text) => typeof text !== "string" || text.trim() === "")) {
        problems.push(`Grammar exercise "${exercise.id}" has an empty option explanation.`);
      }
    }
  }

  return problems;
}

/** Validate grammar after review filtering, where the lower DEC-32 inventory applies. */
export function shownGrammarProblems(
  rules: GrammarRule[],
  exercises: Exercise[],
  explanations: Record<string, string[]>,
): string[] {
  const problems: string[] = [];
  const exerciseIds = new Set(exercises.map(({ id }) => id));
  const ruleIds = new Set(rules.map(({ id }) => id));
  for (const id of duplicateIds(rules.map(({ id }) => id))) {
    problems.push(`Duplicate grammar rule id "${id}".`);
  }
  for (const id of duplicateIds(exercises.map(({ id }) => id))) {
    problems.push(`Duplicate grammar exercise id "${id}".`);
  }
  for (const rule of rules) {
    if (rule.title.trim() === "" || rule.body.trim() === "") {
      problems.push(`Missing text for grammar rule "${rule.id}".`);
    }
    if (rule.examples.length !== 2 || rule.examples.some((example) => example.trim() === "")) {
      problems.push(`Grammar rule "${rule.id}" must have exactly two non-empty examples.`);
    }
    const own = exercises.filter((exercise) => exercise.senseIds[0] === `rule:${rule.id}`);
    if (new Set(own.map(({ familyId }) => familyId)).size < 5) {
      problems.push(`Grammar rule "${rule.id}" has fewer than five visible families.`);
    }
    if (own.filter(isChoiceComprehension).length < 2) {
      problems.push(`Grammar rule "${rule.id}" has fewer than two visible choice comprehensions.`);
    }
    if (!own.some(isTypedRecall)) {
      problems.push(`Grammar rule "${rule.id}" has no visible typed recall.`);
    }
    for (const id of rule.exerciseIds) {
      if (!exerciseIds.has(id)) problems.push(`Grammar rule "${rule.id}" names unknown exercise "${id}".`);
    }
  }
  for (const exercise of exercises) {
    if (
      exercise.skill !== "grammar" ||
      exercise.senseIds.length !== 1 ||
      !exercise.senseIds[0]?.startsWith("rule:") ||
      !ruleIds.has(exercise.senseIds[0].slice(5))
    ) {
      problems.push(`Grammar exercise "${exercise.id}" names an unknown visible grammar rule.`);
    }
    for (const problem of exerciseProblems(exercise)) {
      problems.push(`Grammar exercise "${exercise.id}": ${problem}`);
    }
    if (exercise.kind === "choice") {
      const list = explanations[exercise.id];
      if (!list || list.length !== exercise.options.length || list.some((text) => text.trim() === "")) {
        problems.push(`Grammar exercise "${exercise.id}" needs one explanation per option.`);
      }
    }
  }
  return problems;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function duplicateIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) (seen.has(id) ? duplicates : seen).add(id);
  return [...duplicates];
}
