import { describe, expect, it } from "vitest";
import { loadSamplePack } from "../content/samplePack.ts";
import { createMemoryStore } from "../data/memoryStore.ts";
import type { SeenFamily } from "../data/learningStore.ts";
import { exercisesForTask, isSetTask, sensesShownBy } from "./taskExercises.ts";

const pack = loadSamplePack();
const sense = pack.senses[0]!.id;
const own = pack.exercises.filter((e) => e.senseIds.includes(sense));
const families = [...new Set(own.map((e) => e.familyId))];

const seen = (familyId: string): SeenFamily => ({ senseId: sense, familyId });

describe("exercisesForTask check", () => {
  it("uses only unseen families, whatever phase exposed the seen ones", () => {
    const allButOne = families.slice(0, -1).map(seen);
    const last = families[families.length - 1]!;
    expect(exercisesForTask(`check:${sense}`, pack.exercises, allButOne)[0]?.exercise.familyId).toBe(last);
    expect(exercisesForTask(`check:${sense}`, pack.exercises, [...allButOne, seen(last)])).toEqual([]);
  });

  it("never picks a family that has only a practice answer", async () => {
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    const practiced = own.find((e) => e.familyId === families[0])!;
    const oppId = await store.allocateOpportunity({
      taskSlotId: "plan:learn:x|e",
      attemptOrdinal: 1,
      itemId: practiced.id,
      itemVersion: practiced.version,
      evidenceType: practiced.evidenceType,
      phase: "practice",
      familyId: practiced.familyId,
      senseIds: practiced.senseIds,
    });
    await store.submitAttempt({
      opportunityId: oppId,
      operationId: crypto.randomUUID(),
      outcome: "correct",
      confidence: null,
      aided: false,
    });
    expect(await store.listEvidenceEvents()).toEqual([]);
    const picked = exercisesForTask(`check:${sense}`, pack.exercises, await store.listSeenFamilies());
    expect(picked[0]?.exercise.familyId).not.toBe(families[0]);
    expect(picked.length).toBe(1);
  });
});

describe("exercisesForTask spelling tasks", () => {
  const [a, b] = pack.senses;
  const id = (kind: string) => `${kind}:double_missing:${a!.id}+${b!.id}`;

  it("builds one practice-phase typed item per word of a practice task", () => {
    const items = exercisesForTask(id("spell"), pack.exercises, [], pack.senses);
    expect(items.map((x) => x.exercise.id)).toEqual([
      `gen:spell-practice:double_missing:${a!.id}`,
      `gen:spell-practice:double_missing:${b!.id}`,
    ]);
    expect(items.every((x) => x.phase === "practice")).toBe(true);
  });

  it("builds transfer items, and nothing when a word is unknown", () => {
    const items = exercisesForTask(id("transfer"), pack.exercises, [], pack.senses);
    expect(items.map((x) => x.exercise.id)).toEqual([
      `gen:spell-transfer:double_missing:${a!.id}`,
      `gen:spell-transfer:double_missing:${b!.id}`,
    ]);
    expect(exercisesForTask(`transfer:double_missing:${a!.id}+nope`, pack.exercises, [], pack.senses)).toEqual([]);
    expect(exercisesForTask("spell:nonsense:x+y", pack.exercises, [], pack.senses)).toEqual([]);
  });

  it("shows the practice words and nothing for transfer", () => {
    expect(sensesShownBy(id("spell"), pack.exercises, pack.senses)).toEqual([a!.id, b!.id]);
    expect(sensesShownBy(id("transfer"), pack.exercises, pack.senses)).toEqual([]);
  });
});

describe("game tasks", () => {
  it("shows every sense of the game and has no exercises", () => {
    expect(sensesShownBy("game:memory:x+y+z+w", pack.exercises, pack.senses)).toEqual(["x", "y", "z", "w"]);
    expect(exercisesForTask("game:memory:x+y+z+w", pack.exercises, [])).toEqual([]);
  });
});

describe("isSetTask", () => {
  it("is true for learn, check, recall and spelling tasks only", () => {
    for (const id of ["learn:a", "check:a", "recall:a", "spell:silent_letter:a+b", "transfer:silent_letter:a+b"]) {
      expect(isSetTask(id)).toBe(true);
    }
    for (const id of ["game:tiles:a+b", "assess", "set", "sim:1"]) expect(isSetTask(id)).toBe(false);
  });
});

describe("focus tasks", () => {
  const gen = ["a", "b", "c"].map((id) => ({ id, lemma: `word${id}`, pos: "noun", gloss: `gloss ${id}` }));
  const focusOf = (m: Record<string, [string, string]>) => (id: string) =>
    ({ meaning: m[id]![0], spelling: m[id]![1] }) as never;

  it("follows each word's statuses", () => {
    const items = exercisesForTask(
      "focus:a+b+c",
      [],
      [],
      gen,
      focusOf({
        a: ["knows", "needs_practice"],
        b: ["needs_practice", "knows"],
        c: ["knows", "not_checked"],
      }),
    );
    expect(items.map((x) => [x.exercise.senseIds[0], x.exercise.kind, x.exercise.id.split(":")[1]])).toEqual([
      ["a", "typed", "recall"],
      ["b", "choice", "gloss"],
      ["c", "typed", "rewrite"],
    ]);
    expect(items.every((x) => x.phase === "practice")).toBe(true);
  });

  it("gives the independent item the gloss only, with no first letter or count", () => {
    const [item] = exercisesForTask("focus:c", [], [], gen, focusOf({ c: ["knows", "not_checked"] }));
    const e = item!.exercise;
    expect(e.kind).toBe("typed");
    if (e.kind === "typed") {
      expect(e.prompt).not.toMatch(/"w"/);
      expect(e.prompt).not.toMatch(/\d/);
    }
  });

  it("gives words that know both skills no items", () => {
    expect(exercisesForTask("focus:a", [], [], gen, focusOf({ a: ["knows", "knows"] }))).toEqual([]);
  });

  it("cannot be played when a word is missing, and counts as a set task", () => {
    expect(exercisesForTask("focus:a+zzz", [], [], gen)).toEqual([]);
    expect(isSetTask("focus:a+b+c")).toBe(true);
    expect(sensesShownBy("focus:a+b+c", [], gen)).toEqual([]);
  });
});

describe("grammar tasks in exercisesForTask and sensesShownBy", () => {
  it("shows no word for a grammar task and gives no items without grammar exercises", () => {
    for (const id of ["glesson:ch-g01-a", "grelesson:ch-g01-a", "gcheck:ch-g01-a"]) {
      expect(sensesShownBy(id, pack.exercises, pack.senses)).toEqual([]);
      expect(exercisesForTask(id, pack.exercises, [])).toEqual([]);
      expect(isSetTask(id)).toBe(false);
    }
  });
});
