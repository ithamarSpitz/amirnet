import { DEFAULT_PROFILE } from "../core/examProfile";

export type SimSectionType = "sentence_completion" | "reading" | "restatement";
export type SimLevel = 1 | 2 | 3;
export type SimQuestion = {
  id: string;
  stem: string;
  options: string[];
  answer: number;
};
export type SimSection = {
  id: string;
  type: SimSectionType;
  level: SimLevel;
  version: number;
  passage: string | null;
  questions: SimQuestion[];
};
export type ReviewStatus = "pending_cross_provider" | "passed" | "rejected";
export type SimBankFile = {
  bankId: string;
  version: number;
  review_status: ReviewStatus;
  sections: SimSection[];
};
export type SimBankHebrew = {
  bankId: string;
  explanations: Record<string, string>;
};
export type SimBank = {
  bankId: string;
  version: number;
  sections: SimSection[];
  explanations: Record<string, string>;
};
export type SimBankFiles = {
  banks: Record<string, unknown>;
  hebrew: Record<string, unknown>;
};

const REVIEW_STATUSES = ["pending_cross_provider", "passed", "rejected"];
const TYPES: SimSectionType[] = [
  "sentence_completion",
  "reading",
  "restatement",
];

const repositoryFiles: SimBankFiles = {
  banks: import.meta.glob("../../content/simulations/*.json", {
    eager: true,
    import: "default",
  }),
  hebrew: import.meta.glob("../../content/simulations/he/*.json", {
    eager: true,
    import: "default",
  }),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function coreQuestions(type: string): number | undefined {
  return DEFAULT_PROFILE.core.find((section) => section.type === type)
    ?.questions;
}

export function bankProblems(
  bank: SimBankFile,
  he: SimBankHebrew | undefined,
  practiceTexts: string[],
): string[] {
  const problems: string[] = [];
  const raw: unknown = bank;
  if (!isRecord(raw)) return ["Bank is not an object."];
  const bankId = typeof raw.bankId === "string" ? raw.bankId : "";
  const label = `Bank "${bankId}"`;
  if (!bankId) problems.push("Bank has no bankId.");
  if (!isPositiveInt(raw.version))
    problems.push(`${label} version must be a positive integer.`);
  if (
    typeof raw.review_status !== "string" ||
    !REVIEW_STATUSES.includes(raw.review_status)
  ) {
    problems.push(
      `${label} has invalid review_status "${str(raw.review_status)}".`,
    );
  }
  const hebrew: unknown = he;
  if (!isRecord(hebrew)) {
    problems.push(`${label} has no Hebrew partner file.`);
  } else if (hebrew.bankId !== bankId) {
    problems.push(
      `${label} Hebrew partner bankId "${str(hebrew.bankId)}" does not match.`,
    );
  }
  const explanations: Record<string, unknown> =
    isRecord(hebrew) && isRecord(hebrew.explanations)
      ? hebrew.explanations
      : {};
  if (isRecord(hebrew) && !isRecord(hebrew.explanations)) {
    problems.push(`${label} Hebrew partner has no explanations object.`);
  }

  if (!Array.isArray(raw.sections)) {
    problems.push(`${label} sections must be a list.`);
    return problems;
  }

  const practice = new Set(practiceTexts.map(normalise));
  const seen = new Set<string>();
  const questionIds = new Set<string>();
  const checkId = (id: unknown, what: string): void => {
    if (typeof id !== "string" || id === "") {
      problems.push(`${label} has a ${what} without a string id.`);
      return;
    }
    if (!id.startsWith("sim-"))
      problems.push(`${what} id "${id}" must start with "sim-".`);
    if (seen.has(id)) problems.push(`Duplicate id "${id}" in ${label}.`);
    seen.add(id);
  };

  for (const sectionRaw of raw.sections as unknown[]) {
    if (!isRecord(sectionRaw)) {
      problems.push(`${label} has a section that is not an object.`);
      continue;
    }
    checkId(sectionRaw.id, "section");
    const sid = str(sectionRaw.id);
    const type = sectionRaw.type;
    if (typeof type !== "string" || !TYPES.includes(type as SimSectionType)) {
      problems.push(`Section "${sid}" has invalid type "${str(type)}".`);
    }
    if (
      sectionRaw.level !== 1 &&
      sectionRaw.level !== 2 &&
      sectionRaw.level !== 3
    ) {
      problems.push(`Section "${sid}" level must be 1, 2 or 3.`);
    }
    if (!isPositiveInt(sectionRaw.version)) {
      problems.push(`Section "${sid}" version must be a positive integer.`);
    }

    const passage = sectionRaw.passage;
    if (type === "reading") {
      if (typeof passage !== "string") {
        problems.push(
          `Section "${sid}" reading passage must be a string of 120 to 300 words.`,
        );
      } else {
        const words = passage
          .split(/\s+/)
          .filter((token) => /\p{L}/u.test(token)).length;
        if (words < 120 || words > 300) {
          problems.push(
            `Section "${sid}" passage has ${words} words; it needs 120 to 300.`,
          );
        }
        if (practice.has(normalise(passage))) {
          problems.push(`Section "${sid}" passage repeats a practice text.`);
        }
      }
    } else if (passage !== null) {
      problems.push(`Section "${sid}" must have passage null.`);
    }

    if (!Array.isArray(sectionRaw.questions)) {
      problems.push(`Section "${sid}" questions must be a list.`);
      continue;
    }
    const expected = typeof type === "string" ? coreQuestions(type) : undefined;
    if (expected !== undefined && sectionRaw.questions.length !== expected) {
      problems.push(
        `Section "${sid}" has ${sectionRaw.questions.length} questions; ${type} needs ${expected}.`,
      );
    }

    for (const q of sectionRaw.questions as unknown[]) {
      if (!isRecord(q)) {
        problems.push(`Section "${sid}" has a question that is not an object.`);
        continue;
      }
      checkId(q.id, "question");
      const qid = str(q.id);
      questionIds.add(qid);
      const options = q.options;
      if (!Array.isArray(options) || options.length !== 4) {
        problems.push(`Question "${qid}" needs exactly 4 options.`);
      } else {
        if (options.some((o) => typeof o !== "string" || o.trim() === "")) {
          problems.push(`Question "${qid}" has an empty option.`);
        } else {
          const keys = new Set(
            options.map((o: string) => o.trim().toLowerCase()),
          );
          if (keys.size !== 4)
            problems.push(`Question "${qid}" has duplicate options.`);
        }
      }
      if (
        typeof q.answer !== "number" ||
        !Number.isInteger(q.answer) ||
        q.answer < 0 ||
        q.answer > 3
      ) {
        problems.push(`Question "${qid}" answer must be an integer 0 to 3.`);
      }
      if (typeof q.stem !== "string" || q.stem.trim() === "") {
        problems.push(`Question "${qid}" needs a non-empty stem.`);
      } else {
        if (type === "sentence_completion") {
          const runs = q.stem.match(/_+/g) ?? [];
          if (runs.length !== 1 || runs[0] !== "____") {
            problems.push(
              `Question "${qid}" stem needs exactly one blank written ____.`,
            );
          }
        }
        if (practice.has(normalise(q.stem))) {
          problems.push(`Question "${qid}" stem repeats a practice text.`);
        }
      }
      const explanation = explanations[qid];
      if (typeof explanation !== "string" || explanation.trim() === "") {
        problems.push(`Question "${qid}" has no Hebrew explanation.`);
      }
    }
  }

  for (const key of Object.keys(explanations)) {
    if (!questionIds.has(key))
      problems.push(`Hebrew partner has extra key "${key}".`);
  }
  return problems;
}

export function inventoryProblems(bank: SimBankFile): string[] {
  const problems: string[] = [];
  const sections = Array.isArray(bank?.sections) ? bank.sections : [];
  const needs: [SimSectionType, number][] = [
    ["sentence_completion", 3],
    ["reading", 1],
    ["restatement", 2],
  ];
  for (const level of [1, 2, 3]) {
    for (const [type, min] of needs) {
      const count = sections.filter(
        (s) => s?.level === level && s?.type === type,
      ).length;
      if (count < min) {
        problems.push(
          `Level ${level} has ${count} ${type} sections; it needs at least ${min}.`,
        );
      }
    }
  }
  return problems;
}

function basename(path: string): string {
  return path.match(/([^/]+)\.json$/)?.[1] ?? path;
}

export function loadSimBank(
  options: { includePending?: boolean; files?: SimBankFiles } = {},
): SimBank | null {
  const includePending =
    options.includePending ??
    import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const files = options.files ?? repositoryFiles;
  const partners = Object.entries(files.hebrew);

  let best: SimBank | null = null;
  for (const value of Object.values(files.banks)) {
    if (!isRecord(value)) continue;
    const status = value.review_status;
    if (
      status !== "passed" &&
      !(includePending && status === "pending_cross_provider")
    )
      continue;
    const bank = value as unknown as SimBankFile;
    const partner = partners.find(
      ([, he]) => isRecord(he) && he.bankId === bank.bankId,
    );
    if (!partner || basename(partner[0]) !== bank.bankId) continue;
    const he = partner[1] as SimBankHebrew;
    if (bankProblems(bank, he, []).length > 0) continue;
    const better =
      best === null ||
      bank.version > best.version ||
      (bank.version === best.version && bank.bankId > best.bankId);
    if (better) {
      // DEC-33: a section-level finding holds the section back. Question-level
      // findings remove those questions, unless two or more are removed from
      // the same section, in which case the whole section is held back.
      const excluded = new Set(
        (Array.isArray(value.excluded_by_review) ? value.excluded_by_review : [])
          .filter(isRecord)
          .map((e) => str(e.id)),
      );
      best = {
        bankId: bank.bankId,
        version: bank.version,
        sections: bank.sections.flatMap((section) => {
          if (excluded.has(section.id)) return [];
          const questions = section.questions.filter(
            (question) => !excluded.has(question.id),
          );
          const dropped = section.questions.length - questions.length;
          if (dropped >= 2) return [];
          return dropped === 0 ? [section] : [{ ...section, questions }];
        }),
        explanations: he.explanations,
      };
    }
  }
  return best;
}

/** Text for any JSON value, never throwing (a malformed bank must not crash the app). */
function str(v: unknown): string {
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v) ?? "undefined";
  } catch {
    return "?";
  }
}
