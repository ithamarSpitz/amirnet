import type { ContentItem, ContentPack } from "./schema";

export type ContentProblem = {
  code: string;
  itemId?: string;
  senseId?: string;
  message: string;
};

const HEBREW = /\p{Script=Hebrew}/u;
const EVIDENCE_TYPES = ["recall", "comprehension"] as const;

const blank = (s: string): boolean => s.trim() === "";

function itemProblems(item: ContentItem, mandatory: Set<string>): ContentProblem[] {
  const out: ContentProblem[] = [];
  const add = (code: string, message: string, senseId?: string): void => {
    out.push(
      senseId === undefined
        ? { code, itemId: item.id, message }
        : { code, itemId: item.id, senseId, message },
    );
  };
  if (!Number.isInteger(item.version) || item.version < 1) {
    add("bad_version", `Item ${item.id} has a version that is not a positive integer.`);
  }
  if (blank(item.prompt)) add("empty_prompt", `Item ${item.id} has an empty prompt.`);
  const answers = item.acceptedAnswers.filter((a) => !blank(a));
  if (answers.length === 0) {
    add("no_accepted_answers", `Item ${item.id} has no accepted answers.`);
  }
  if (item.senseIds.length === 0) add("no_senses", `Item ${item.id} names no senses.`);
  const { source, licence, attribution } = item.licence;
  if (blank(source) || blank(licence) || blank(attribution)) {
    add("missing_licence", `Item ${item.id} has an incomplete licence record.`);
  }
  if (HEBREW.test(item.prompt) || item.acceptedAnswers.some((a) => HEBREW.test(a))) {
    add("hebrew_in_item", `Item ${item.id} contains Hebrew text in English fields.`);
  }
  for (const senseId of new Set(item.senseIds)) {
    if (!mandatory.has(senseId)) {
      add("unknown_sense", `Item ${item.id} names unknown sense ${senseId}.`, senseId);
    }
  }
  return out;
}

const keyOf = (p: ContentProblem): string => p.itemId ?? p.senseId ?? "";
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function validateContent(
  pack: ContentPack,
  options: { minFamiliesPerSenseAndType: number },
): ContentProblem[] {
  const problems: ContentProblem[] = [];
  const mandatory = new Set(pack.mandatorySenseIds);

  // Duplicate ids: one problem per duplicated id.
  const idCounts = new Map<string, number>();
  for (const item of pack.items) idCounts.set(item.id, (idCounts.get(item.id) ?? 0) + 1);
  for (const [id, n] of idCounts) {
    if (n > 1) {
      problems.push({
        code: "duplicate_item_id",
        itemId: id,
        message: `Item id ${id} is used by ${n} items.`,
      });
    }
  }

  // Item-level problems.
  const clean: ContentItem[] = [];
  for (const item of pack.items) {
    const found = itemProblems(item, mandatory);
    problems.push(...found);
    if (found.length === 0 && (idCounts.get(item.id) ?? 0) === 1) clean.push(item);
  }

  // Families per mandatory sense and evidence type.
  for (const senseId of mandatory) {
    for (const type of EVIDENCE_TYPES) {
      const families = new Set(
        clean
          .filter((i) => i.evidenceType === type && i.senseIds.includes(senseId))
          .map((i) => i.familyId),
      );
      if (families.size < options.minFamiliesPerSenseAndType) {
        problems.push({
          code: "too_few_families",
          senseId,
          message: `Sense ${senseId} has ${families.size} distinct ${type} families; at least ${options.minFamiliesPerSenseAndType} required.`,
        });
      }
    }
  }

  // Families used for both evidence types (all items, regardless of other problems).
  const typesByFamily = new Map<string, Set<string>>();
  for (const item of pack.items) {
    const set = typesByFamily.get(item.familyId) ?? new Set<string>();
    set.add(item.evidenceType);
    typesByFamily.set(item.familyId, set);
  }
  for (const [familyId, types] of typesByFamily) {
    if (types.size > 1) {
      problems.push({
        code: "family_spans_types",
        message: `Family ${familyId} is used for both recall and comprehension items.`,
      });
    }
  }

  return problems.sort(
    (a, b) =>
      cmp(a.code, b.code) || cmp(keyOf(a), keyOf(b)) || cmp(a.message, b.message),
  );
}
