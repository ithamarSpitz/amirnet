import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyReviewExclusions,
  countryPackProblemsFromFiles,
  loadCountryPackFromFiles,
  type CountryPackFiles,
} from "./countryPack";
import { countryPackProblems } from "./countryPackSync";
import { loadSamplePack } from "./samplePack";
import type { Exercise } from "./exercise";

function fixture(reviewStatus: string = "pending_cross_provider"): CountryPackFiles {
  const sample = loadSamplePack();
  const senses = sample.senses.map((sense) => ({ id: sense.id, lemma: sense.lemma, pos: sense.pos, example: sense.example }));
  const rules = sample.rules.map((rule) => ({ id: rule.id, senseIds: rule.senseIds, exerciseIds: rule.exerciseIds }));
  const hebrewRules = Object.fromEntries(
    sample.rules.map((rule) => [rule.id, { title: "Rule title", body: "Rule body" }]),
  );

  return {
    batches: {
      "/content/countries/switzerland/batches/b1.json": {
        batchId: "b1",
        countryId: "switzerland",
        version: 1,
        review_status: reviewStatus,
        source: { list: "NGSL 1.2", ranks: [1, 1] },
        coverage: [{ rank: 1, lemma: "alpha", status: "included", senseIds: [senses[0]!.id] }],
        senses,
        rules,
        exercises: structuredClone(sample.exercises),
      },
    },
    hebrew: {
      "/content/countries/switzerland/he/b1.json": {
        title: "Batch title",
        glosses: Object.fromEntries(sample.senses.map((sense) => [sense.id, `Gloss ${sense.id}`])),
        rules: hebrewRules,
        explanations: structuredClone(sample.explanations),
      },
      "/content/countries/switzerland/he/story.json": {
        chapters: { c1: "Chapter" },
        stations: Object.fromEntries(sample.stations.map((station) => [station.id, "Station"])),
      },
    },
    stories: {
      "/content/countries/switzerland/story.json": {
        countryId: "switzerland",
        version: 1,
        review_status: "pending_cross_provider",
        opening: "",
        chapters: [
          {
            id: "c1",
            batchIds: ["b1"],
            passage: "",
            stations: sample.stations.map(({ id, exerciseIds }) => ({ id, exerciseIds })),
          },
        ],
        summary: "",
      },
    },
    sources: {
      "NGSL 1.2": "Lemma,SFI Rank\nalpha,1\n",
      "NAWL 1.2": "Word,Rank\nbeta,1\n",
    },
  };
}

function batch(files: CountryPackFiles): Record<string, unknown> {
  return files.batches["/content/countries/switzerland/batches/b1.json"] as Record<string, unknown>;
}

function addGrammar(
  files: CountryPackFiles,
  {
    unitId = "ch-g01",
    stage = 1,
    reviewStatus = "passed",
  }: { unitId?: string; stage?: number; reviewStatus?: string } = {},
): void {
  const ruleId = `${unitId}-word-order`;
  const exercises: Exercise[] = Array.from({ length: 6 }, (_, offset) => {
    const number = offset + 1;
    const common = {
      id: `${ruleId}-${number}`,
      version: 1,
      familyId: `${ruleId}-f${number}`,
      senseIds: [`rule:${ruleId}`],
      skill: "grammar" as const,
      licence: { source: "Original", licence: "CC0", attribution: "AmirNet" },
    };
    return number <= 3
      ? {
          ...common,
          kind: "choice" as const,
          evidenceType: "comprehension" as const,
          template: "cafe" as const,
          passage: null,
          prompt: `Choice ${number}`,
          options: ["One", "Two"],
          correctIndex: 0,
          evidence: null,
        }
      : {
          ...common,
          kind: "typed" as const,
          evidenceType: "recall" as const,
          template: "word_factory" as const,
          prompt: `Typed ${number}`,
          acceptedAnswers: ["answer"],
        };
  });
  files.grammar ??= {};
  files.grammar[`/content/countries/switzerland/grammar/${unitId}.json`] = {
    unitId,
    countryId: "switzerland",
    version: 1,
    review_status: reviewStatus,
    stage,
    rules: [
      {
        id: ruleId,
        examples: ["The guide opened the map.", "The map was open on the table."],
      },
    ],
    exercises,
  };
  files.hebrew[`/content/countries/switzerland/he/${unitId}.json`] = {
    title: `Title ${unitId}`,
    rules: { [ruleId]: { title: `Rule ${unitId}`, body: `Body ${unitId}` } },
    explanations: Object.fromEntries(
      exercises
        .filter((exercise) => exercise.kind === "choice")
        .map((exercise) => [exercise.id, ["First", "Second"]]),
    ),
  };
}

describe("country pack loading", () => {
  it("hides a pending batch by default and shows it when requested", () => {
    const files = fixture();
    expect(loadCountryPackFromFiles(files, "switzerland", { includePending: false })).toBeNull();
    expect(loadCountryPackFromFiles(files, "switzerland", { includePending: true })?.packId).toBe(
      "country-switzerland",
    );
  });

  it("always shows a passed batch", () => {
    const pack = loadCountryPackFromFiles(fixture("passed"), "switzerland", {
      includePending: false,
    });
    expect(pack?.countryId).toBe("switzerland");
    expect(pack?.senses).toHaveLength(loadSamplePack().senses.length);
  });

  it("returns null when the country has no visible batch", () => {
    expect(
      loadCountryPackFromFiles(fixture("rejected"), "switzerland", { includePending: false }),
    ).toBeNull();
    expect(
      loadCountryPackFromFiles(
        { ...fixture(), batches: {} },
        "switzerland",
        { includePending: true },
      ),
    ).toBeNull();
  });

  it("drops empty story stations and adds a fallback station for an unassigned batch", () => {
    const files = fixture("passed");
    const story = files.stories["/content/countries/switzerland/story.json"] as {
      review_status: string;
      chapters: { stations: { exerciseIds: string[] }[] }[];
    };
    // A passed story, so the empty-station filter itself is exercised.
    story.review_status = "passed";
    story.chapters[0]!.stations.forEach((station) => {
      station.exerciseIds = ["not-visible"];
    });
    const pack = loadCountryPackFromFiles(files, "switzerland", { includePending: false });
    expect(pack?.stations).toEqual([
      { id: "b1", exerciseIds: pack?.exercises.map((exercise) => exercise.id), title: "Batch title" },
    ]);
  });

  it("loads grammar text, examples, explanations, and stage order without changing vocabulary", () => {
    const files = fixture("passed");
    const before = loadCountryPackFromFiles(files, "switzerland", { includePending: false })!;
    addGrammar(files, { unitId: "ch-g02", stage: 2 });
    addGrammar(files, { unitId: "ch-g01", stage: 1 });
    const pack = loadCountryPackFromFiles(files, "switzerland", { includePending: false })!;
    expect(pack.grammarRules?.map(({ unitId }) => unitId)).toEqual(["ch-g01", "ch-g02"]);
    expect(pack.grammarRules?.[0]).toMatchObject({
      title: "Rule ch-g01",
      body: "Body ch-g01",
      examples: ["The guide opened the map.", "The map was open on the table."],
    });
    expect(pack.explanations["ch-g01-word-order-1"]).toEqual(["First", "Second"]);
    expect(pack.senses).toEqual(before.senses);
    expect(pack.exercises).toEqual(before.exercises);
    expect(pack.rules).toEqual(before.rules);
    expect(pack.stations).toEqual(before.stations);
  });

  it("hides pending grammar unless pending content is requested", () => {
    const files = fixture("passed");
    addGrammar(files, { reviewStatus: "pending_cross_provider" });
    expect(
      loadCountryPackFromFiles(files, "switzerland", { includePending: false })?.grammarRules,
    ).toEqual([]);
    expect(
      loadCountryPackFromFiles(files, "switzerland", { includePending: true })?.grammarRules,
    ).toHaveLength(1);
  });

  it("never loads rejected grammar as pending content", () => {
    const files = fixture("passed");
    addGrammar(files, { reviewStatus: "rejected" });
    expect(
      loadCountryPackFromFiles(files, "switzerland", { includePending: true })?.grammarRules,
    ).toEqual([]);
  });

  it("hides a grammar rule that review leaves below the visible minimum", () => {
    const files = fixture("passed");
    addGrammar(files);
    const unit = files.grammar?.[
      "/content/countries/switzerland/grammar/ch-g01.json"
    ] as { excluded_by_review: { id: string; finding: string }[] };
    unit.excluded_by_review = [
      { id: "ch-g01-word-order-1", finding: "review" },
      { id: "ch-g01-word-order-2", finding: "review" },
    ];
    const pack = loadCountryPackFromFiles(files, "switzerland", { includePending: false });
    expect(pack?.grammarRules).toEqual([]);
    expect(pack?.grammarExercises).toEqual([]);
  });
});

describe("story gating", () => {
  it("uses a pending story's stations only when pending content is requested", () => {
    const files = fixture("passed");
    const hidden = loadCountryPackFromFiles(files, "switzerland", { includePending: false });
    expect(hidden?.stations.map((s) => s.id)).toEqual(["b1"]);
    const shown = loadCountryPackFromFiles(files, "switzerland", { includePending: true });
    expect(shown?.stations.map((s) => s.id)).toEqual(loadSamplePack().stations.map((s) => s.id));
  });
});

describe("country pack validation", () => {
  it("reports included rows without senses and excluded rows without a reason", () => {
    const files = fixture();
    batch(files).coverage = [{ rank: 1, lemma: "alpha", status: "included", senseIds: [] }];
    expect(
      countryPackProblemsFromFiles(files, "switzerland").some((p) => p.includes("no sense ids")),
    ).toBe(true);
    batch(files).coverage = [{ rank: 1, lemma: "alpha", status: "excluded", reason: "" }];
    expect(
      countryPackProblemsFromFiles(files, "switzerland").some((p) => p.includes("no reason")),
    ).toBe(true);
  });

  it("reports a coverage gap and a duplicate rank", () => {
    const gap = fixture();
    batch(gap).coverage = [];
    expect(countryPackProblemsFromFiles(gap, "switzerland").some((p) => p.includes("missing rank"))).toBe(
      true,
    );

    const duplicate = fixture();
    const coverage = batch(duplicate).coverage as unknown[];
    coverage.push(structuredClone(coverage[0]));
    expect(
      countryPackProblemsFromFiles(duplicate, "switzerland").some((p) => p.includes("duplicates rank")),
    ).toBe(true);
  });

  it("reports a lemma that differs from the source CSV", () => {
    const files = fixture();
    const coverage = batch(files).coverage as { lemma: string }[];
    coverage[0]!.lemma = "wrong";
    expect(
      countryPackProblemsFromFiles(files, "switzerland").some((p) => p.includes("source CSV")),
    ).toBe(true);
  });

  it("reports a missing Hebrew partner", () => {
    const files = fixture();
    delete files.hebrew["/content/countries/switzerland/he/b1.json"];
    expect(
      countryPackProblemsFromFiles(files, "switzerland").some((p) => p.includes("Hebrew partner")),
    ).toBe(true);
  });

  it("reports an invalid review status", () => {
    const files = fixture("unreviewed");
    expect(
      countryPackProblemsFromFiles(files, "switzerland").some((p) => p.includes("review_status")),
    ).toBe(true);
  });

  it("reserves story as a batch id and validates folder metadata", () => {
    const files = fixture();
    batch(files).batchId = "story";
    batch(files).countryId = "england";
    batch(files).version = 0;
    const problems = countryPackProblemsFromFiles(files, "switzerland");
    expect(problems.some((p) => p.includes("reserved"))).toBe(true);
    expect(problems.some((p) => p.includes("countryId"))).toBe(true);
    expect(problems.some((p) => p.includes("positive integer"))).toBe(true);
  });

  it("accepts a valid grammar unit and reports grammar collisions with batch ids", () => {
    const valid = fixture("passed");
    addGrammar(valid);
    expect(countryPackProblemsFromFiles(valid, "switzerland")).toEqual([]);

    const collision = fixture("passed");
    addGrammar(collision);
    batch(collision).batchId = "ch-g01";
    expect(
      countryPackProblemsFromFiles(collision, "switzerland").some((problem) =>
        problem.includes("collides with a batch"),
      ),
    ).toBe(true);
  });

  it("reports grammar file-name mismatches and ids reused across units", () => {
    const files = fixture("passed");
    addGrammar(files);
    files.grammar!["/content/countries/switzerland/grammar/ch-g02.json"] = structuredClone(
      files.grammar!["/content/countries/switzerland/grammar/ch-g01.json"],
    );
    files.hebrew["/content/countries/switzerland/he/ch-g02.json"] = structuredClone(
      files.hebrew["/content/countries/switzerland/he/ch-g01.json"],
    );

    const problems = countryPackProblemsFromFiles(files, "switzerland");
    expect(problems.some((problem) => problem.includes("does not match file name"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Duplicate grammar unit id"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Duplicate grammar rule id"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Duplicate grammar exercise id"))).toBe(true);
  });

  it("has no problems in any country directory under content/countries", () => {
    const countries = readdirSync("content/countries", { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(countries).toContain("switzerland");
    expect(countries).toContain("england");
    for (const countryId of countries) {
      expect(countryPackProblems(countryId)).toEqual([]);
    }
  });
});

describe("review exclusions (DEC-32)", () => {
  it("drops excluded exercises and hides a sense that falls below the minimum", () => {
    const files = fixture("passed");
    const b = batch(files) as {
      exercises: { id: string; senseIds: string[] }[];
      excluded_by_review?: { id: string; finding: string }[];
    };
    const sense = loadSamplePack().senses[0]!.id;
    const own = b.exercises.filter((e) => e.senseIds.length === 1 && e.senseIds[0] === sense);
    b.excluded_by_review = [{ id: own[0]!.id, finding: "f-1: test" }];
    const pack = loadCountryPackFromFiles(files, "switzerland", { includePending: false })!;
    expect(pack.exercises.some((e) => e.id === own[0]!.id)).toBe(false);
    const left = pack.exercises.filter((e) => e.senseIds.includes(sense));
    const families = new Set(left.map((e) => e.familyId)).size;
    expect(pack.senses.some((s) => s.id === sense)).toBe(families >= 3);
    expect(pack.exercises.every((e) => e.senseIds.every((id) => pack.senses.some((s) => s.id === id)))).toBe(true);
  });

  it("hides a sense whose last comprehension exercise is excluded", () => {
    const files = fixture("passed");
    const b = batch(files) as { exercises: { id: string; senseIds: string[]; evidenceType: string }[] };
    const sense = loadSamplePack().senses[0]!.id;
    const comp = b.exercises.filter((e) => e.senseIds.includes(sense) && e.evidenceType === "comprehension");
    const shown = applyReviewExclusions({
      ...(b as unknown as Parameters<typeof applyReviewExclusions>[0]),
      excluded_by_review: comp.map((e) => ({ id: e.id, finding: "f" })),
    });
    expect(shown.senses.some((s) => s.id === sense)).toBe(false);
  });

  it("reports an exclusion of an unknown exercise or without a finding", () => {
    const files = fixture();
    batch(files).excluded_by_review = [{ id: "nope", finding: "" }];
    const problems = countryPackProblemsFromFiles(files, "switzerland");
    expect(problems.some((p) => p.includes("unknown exercise"))).toBe(true);
    expect(problems.some((p) => p.includes("without a finding"))).toBe(true);
  });
});

