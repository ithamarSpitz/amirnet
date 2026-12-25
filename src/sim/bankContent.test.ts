import { describe, expect, it } from "vitest";
import {
  bankProblems,
  inventoryProblems,
  loadSimBank,
  type SimBankFile,
  type SimBankHebrew,
} from "./bank";
import bankFiles from "./bankFiles";
import { loadSimBankAsync } from "./bankLoader";

const bank = Object.values(
  import.meta.glob<SimBankFile>("../../content/simulations/bank-v1.json", {
    eager: true,
    import: "default",
  }),
)[0] as SimBankFile;
const he = Object.values(
  import.meta.glob<SimBankHebrew>("../../content/simulations/he/bank-v1.json", {
    eager: true,
    import: "default",
  }),
)[0] as SimBankHebrew;

type Exercise = { prompt?: unknown; passage?: unknown };
type Pack = {
  senses?: { example?: unknown }[];
  exercises?: Exercise[];
  chapters?: { passage?: unknown }[];
};

function json(pattern: Record<string, unknown>): Pack[] {
  return Object.values(pattern) as Pack[];
}

function practiceTexts(): string[] {
  const packs = [
    ...json(
      import.meta.glob("../../content/countries/switzerland/batches/*.json", {
        eager: true,
        import: "default",
      }),
    ),
    ...json(
      import.meta.glob("../../content/samples/*.json", {
        eager: true,
        import: "default",
      }),
    ),
  ];
  const story = json(
    import.meta.glob("../../content/countries/switzerland/*.json", {
      eager: true,
      import: "default",
    }),
  );
  const texts: string[] = [];
  const add = (value: unknown): void => {
    if (typeof value === "string" && value.trim() !== "") texts.push(value);
  };
  for (const pack of packs) {
    for (const sense of pack.senses ?? []) add(sense.example);
    for (const ex of pack.exercises ?? []) {
      add(ex.prompt);
      add(ex.passage);
    }
  }
  for (const file of story)
    for (const chapter of file.chapters ?? []) add(chapter.passage);
  return texts;
}

describe("bank-v1 content", () => {
  it("loads with its current review exclusions", () => {
    expect(() => loadSimBank({ files: bankFiles })).not.toThrow();
    expect(loadSimBank({ files: bankFiles })?.bankId).toBe("bank-v1");
  });

  it("loads on demand and gives the same bank", async () => {
    expect(await loadSimBankAsync()).toEqual(loadSimBank({ files: bankFiles }));
  });

  it("has no bank or inventory problems", () => {
    const texts = practiceTexts();
    expect(texts.length).toBeGreaterThan(100);
    expect(bankProblems(bank, he, texts)).toEqual([]);
    expect(inventoryProblems(bank)).toEqual([]);
  });

  it("has the agreed identity and size", () => {
    expect(bank.bankId).toBe("bank-v1");
    expect(bank.version).toBe(1);
    // DEC-32 (2026-12-13): passed with per-section exclusions after the Codex review.
    expect(["pending_cross_provider", "passed"]).toContain(bank.review_status);
    expect(bank.sections).toHaveLength(18);
    const questions = bank.sections.flatMap((s) => s.questions);
    expect(questions).toHaveLength(69);
    for (const section of bank.sections) {
      const initials = {
        sentence_completion: "sc",
        reading: "rd",
        restatement: "rs",
      }[section.type];
      expect(section.id).toMatch(
        new RegExp(`^sim-${initials}-l${section.level}-\\d+$`),
      );
      for (const [i, q] of section.questions.entries())
        expect(q.id).toBe(`${section.id}-q${i + 1}`);
    }
  });

  it("keeps reading passages between 180 and 260 words", () => {
    const readings = bank.sections.filter((s) => s.type === "reading");
    expect(readings).toHaveLength(3);
    for (const s of readings) {
      const count = (s.passage ?? "")
        .split(/\s+/)
        .filter((token) => /\p{L}/u.test(token)).length;
      expect(count).toBeGreaterThanOrEqual(180);
      expect(count).toBeLessThanOrEqual(260);
    }
  });

  it("spreads right answers over indexes 0 to 3", () => {
    const counts = [0, 0, 0, 0];
    for (const s of bank.sections)
      for (const q of s.questions)
        counts[q.answer] = (counts[q.answer] ?? 0) + 1;
    for (const count of counts) {
      expect(count).toBeGreaterThanOrEqual(15);
      expect(count).toBeLessThanOrEqual(20);
    }
  });
});
