import { describe, expect, it } from "vitest";
import type { Exercise } from "../content/exercise";
import { createMemoryStore } from "../data/memoryStore";
import type { PlanAttempt, SpellingErrorRow, SpellingSource } from "../data/learningStore";
import { t } from "../i18n/index.ts";
import { finishTask, recordAnswer } from "./attempt";
import { planCurrent, startNextLearningDay } from "./planToday";
import { RULE_WORDS, parseSpellingTask, planSpelling } from "./spellingPractice";
import type { SpellingDay } from "./spellingPatterns";

const LEMMAS: Record<string, string> = {
  a: "committee",
  b: "accommodate",
  c: "address",
  d: "success",
  e: "occurrence",
  f: "possess",
  x: "cat",
  p: "achieve",
  q: "ceiling",
  r: "field",
  y: "tomorrow",
  z: "beginning",
};
const lemmaOf = (id: string) => LEMMAS[id];
const CAT = "double_missing";

function att(seq: number, senseId: string, itemId = `r-${senseId}`): PlanAttempt {
  return {
    opportunityId: `o${seq}-${senseId}-${itemId}`,
    taskSlotId: `p${seq}:learn:${senseId}|${itemId}`,
    itemId,
    familyId: `f-${senseId}`,
    senseIds: [senseId],
    evidenceType: "recall",
    phase: "initial",
    outcome: "correct",
    confidence: null,
    aided: false,
    submittedAt: new Date(2027, 0, seq),
  };
}

function day(
  seq: number,
  senses: string[],
  tasks: { taskId: string; status: "pending" | "done" }[] = [],
  extra: PlanAttempt[] = [],
): SpellingDay {
  return { planId: `p${seq}`, seq, tasks, attempts: [...senses.map((s) => att(seq, s)), ...extra] };
}

function row(seq: number, senseId: string, cat = CAT, over: Partial<SpellingErrorRow> = {}): SpellingErrorRow {
  return {
    opportunityId: `e${seq}-${senseId}-${cat}`,
    senseId,
    planId: `p${seq}`,
    localDay: "2027-01-01",
    source: "study" as SpellingSource,
    aided: false,
    categories: [cat],
    typo: false,
    ...over,
  };
}

const done = (taskId: string) => ({ taskId, status: "done" as const });
const input = (days: SpellingDay[], recent: SpellingErrorRow[], excluded: string[] = []) => ({
  errors: { recent, counts: [] },
  days,
  lemmaOf,
  excluded: new Set(excluded),
});

const STUDY = ["a", "b", "c", "d", "e", "f", "x"];
const SUPPORTED_ROWS = [row(1, "a"), row(1, "b"), row(2, "c")];

describe("planSpelling practice", () => {
  it("adds one practice with up to 4 eligible senses, senses with rows first", () => {
    const plan = planSpelling(input([day(1, STUDY), day(2, STUDY)], SUPPORTED_ROWS));
    expect(plan.practice?.id).toBe(`spell:${CAT}:a+b+c+d`);
    expect(plan.practice?.kind).toBe("spelling_practice");
    expect(plan.practice?.minutes).toBe(4);
    expect(plan.practiceDue).toBe(false);
    expect(plan.transfer).toBeNull();
  });

  it("adds none for a possible category", () => {
    expect(planSpelling(input([day(1, STUDY), day(2, STUDY)], [row(1, "a")])).practice).toBeNull();
    expect(planSpelling(input([day(1, STUDY), day(2, STUDY)], [])).practice).toBeNull();
  });

  it("adds none when fewer than 2 senses are eligible", () => {
    const days = [day(1, ["a", "x"]), day(2, ["a", "x", "c"])];
    const rows = [row(1, "a"), row(1, "x"), row(2, "a")];
    // `x` (cat) has no double letter; `c` is not studied before... it is, but excluded here.
    expect(planSpelling(input(days, rows, ["c"])).practice).toBeNull();
    expect(planSpelling(input(days, rows)).practice?.id).toBe(`spell:${CAT}:a+c`);
  });

  it("leaves out senses learned or assessed in this plan, and the rule-card words", () => {
    const plan = planSpelling(input([day(1, STUDY), day(2, STUDY)], SUPPORTED_ROWS, ["a", "d"]));
    expect(plan.practice?.id).toBe(`spell:${CAT}:b+c+e+f`);
    const lemmas: Record<string, string> = { ...LEMMAS, e: "happy" };
    const withRule = planSpelling({ ...input([day(1, STUDY), day(2, STUDY)], SUPPORTED_ROWS), lemmaOf: (id) => lemmas[id] });
    expect(withRule.practice?.id).toBe(`spell:${CAT}:a+b+c+d`);
  });

  it("is due once supported for 2 learning days, with no practice planned in the last 2", () => {
    const days = [day(1, STUDY), day(2, STUDY), day(3, STUDY)];
    expect(planSpelling(input(days, SUPPORTED_ROWS)).practiceDue).toBe(true);
    const planned = [day(1, STUDY), day(2, STUDY), day(3, STUDY, [{ taskId: `spell:${CAT}:a+b`, status: "pending" }])];
    const again = planSpelling(input(planned, SUPPORTED_ROWS));
    // planned on the previous learning day: not chosen again
    expect(again.practice).toBeNull();
    const older = [day(1, STUDY), day(2, STUDY, [{ taskId: `spell:${CAT}:a+b`, status: "pending" }]), day(3, STUDY)];
    expect(planSpelling(input(older, SUPPORTED_ROWS)).practiceDue).toBe(false);
    expect(planSpelling(input(older, SUPPORTED_ROWS)).practice).not.toBeNull();
  });

  it("does not repeat the previous day's category when another is supported", () => {
    const ie = [row(1, "p", "ie_ei"), row(1, "q", "ie_ei"), row(2, "r", "ie_ei")];
    const rows = [...SUPPORTED_ROWS, row(1, "c"), row(2, "a"), ...ie];
    const days = [day(1, [...STUDY, "p", "q", "r"]), day(2, [...STUDY, "p", "q", "r"])];
    const first = planSpelling(input(days, rows));
    expect(first.practice?.id.startsWith(`spell:${CAT}:`)).toBe(true);
    const next = planSpelling(
      input([days[0]!, { ...days[1]!, tasks: [{ taskId: first.practice!.id, status: "pending" }] }], rows),
    );
    expect(next.practice?.id.startsWith("spell:ie_ei:")).toBe(true);
  });

  it("covers every supported category within 3 learning days, oldest practice first", () => {
    const cats = ["double_missing", "ie_ei"] as const;
    const names: Record<string, string[]> = { double_missing: ["a", "b", "c"], ie_ei: ["p", "q", "r"] };
    const rows = cats.flatMap((c) => [row(1, names[c]![0]!, c), row(1, names[c]![1]!, c), row(2, names[c]![2]!, c)]);
    const all = [...STUDY, "p", "q", "r"];
    const days: SpellingDay[] = [day(1, all), day(2, all)];
    const lastPlanned: Record<string, number> = {};
    for (let seq = 3; seq <= 12; seq++) {
      const plan = planSpelling(input(days, rows));
      const cat = plan.practice?.id.split(":")[1];
      if (cat) {
        lastPlanned[cat] = seq;
        days.push(day(seq, all, [done(plan.practice!.id)]));
      } else days.push(day(seq, all));
      for (const c of cats) {
        if (seq >= 5) expect(seq - (lastPlanned[c] ?? 0)).toBeLessThanOrEqual(3);
      }
    }
  });
});

describe("planSpelling transfer", () => {
  const PR = `spell:${CAT}:a+b+c`;
  const practised = [att(4, "a", `gen:spell-practice:${CAT}:a`), att(4, "b", `gen:spell-practice:${CAT}:b`), att(4, "c", `gen:spell-practice:${CAT}:c`)];
  const base = () => [
    day(1, ["a", "b", "y"]),
    day(2, ["c", "d", "e"]),
    day(3, ["f"]),
    day(4, ["z"], [done(PR)], practised),
  ];

  it("appears on a later day than a finished practice, with words never practised", () => {
    const plan = planSpelling(input(base(), SUPPORTED_ROWS));
    expect(plan.transfer?.kind).toBe("spelling_transfer");
    expect(plan.transfer?.minutes).toBe(2);
    const ids = plan.transfer!.id.split(":")[2]!.split("+");
    expect(ids).toHaveLength(2);
    for (const used of ["a", "b", "c"]) expect(ids).not.toContain(used);
    // prefers senses first studied after the category became supported (day 2)
    expect(ids).toEqual(["f", "z"]);
  });

  it("is not planned while the practice is unfinished, or on the day of the same category's practice", () => {
    const pending = base();
    pending[3] = { ...pending[3]!, tasks: [{ taskId: PR, status: "pending" }] };
    expect(planSpelling(input(pending, SUPPORTED_ROWS)).transfer).toBeNull();
    // Only this category is active, so a practice of it today leaves no transfer.
    const later = base();
    later[3] = { ...later[3]!, tasks: [] };
    const plan = planSpelling(input([...later, day(5, [])], SUPPORTED_ROWS));
    expect(plan.practice).not.toBeNull();
    expect(plan.transfer).toBeNull();
  });

  it("needs 2 words with no row of the category, never used before", () => {
    expect(planSpelling(input(base(), [...SUPPORTED_ROWS, row(2, "d"), row(2, "e"), row(2, "f"), row(2, "y"), row(2, "z")])).transfer).toBeNull();
    expect(planSpelling(input(base(), SUPPORTED_ROWS, ["f"])).transfer?.id).toBe(`transfer:${CAT}:z+d`);
  });

  it("goes with a practice of another category on the same day", () => {
    const ie = [row(1, "p", "ie_ei"), row(1, "q", "ie_ei"), row(2, "r", "ie_ei")];
    const days = base();
    for (const d of days) d.attempts.push(att(d.seq, "p"), att(d.seq, "q"), att(d.seq, "r"));
    const plan = planSpelling(input(days, [...SUPPORTED_ROWS, ...ie]));
    expect(plan.practice?.id.startsWith("spell:ie_ei:")).toBe(true);
    expect(plan.transfer?.id.startsWith(`transfer:${CAT}:`)).toBe(true);
  });
});

describe("parseSpellingTask and rule text", () => {
  it("parses practice and transfer ids", () => {
    expect(parseSpellingTask("spell:ie_ei:a+b")).toEqual({ kind: "practice", category: "ie_ei", senseIds: ["a", "b"] });
    expect(parseSpellingTask("transfer:vowel:a+b")?.kind).toBe("transfer");
    expect(parseSpellingTask("spell:other:a+b")).toBeNull();
    expect(parseSpellingTask("learn:a")).toBeNull();
  });

  it("has a rule card for each pattern category that shows its listed words", () => {
    for (const [cat, words] of Object.entries(RULE_WORDS)) {
      const body = t(`spelling.rule.${cat}.body`);
      expect(t(`spelling.rule.${cat}.title`)).not.toBe("");
      const english = body.match(/[A-Za-z]+/g)?.map((w) => w.toLowerCase()) ?? [];
      for (const w of words) expect(english).toContain(w);
      // Letters and sounds are fine; every full word of the card must be listed.
      const fragments = ["able", "ible", "tion", "ssion"];
      for (const w of english.filter((x) => x.length > 3 && !fragments.includes(x))) expect(words).toContain(w);
    }
  });
});

describe("planning from the store", () => {
  const typedEx = (s: string): Exercise => ({
    id: `r-${s}`,
    version: 1,
    familyId: `fam-${s}`,
    senseIds: [s],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence: { source: "t", licence: "t", attribution: "t" },
    kind: "typed",
    prompt: "p",
    acceptedAnswers: [LEMMAS[s]!],
  });

  async function history() {
    let now = new Date("2027-01-10T08:00:00Z").getTime();
    const store = createMemoryStore({ now: () => new Date(now) });
    const rows: SpellingErrorRow[] = [];
    let seq = 0;
    for (const senses of [["a", "b", "c", "d", "e"], ["a", "b", "c", "d", "e"]]) {
      const tasks = senses.map((s) => ({ id: `learn:${s}`, kind: "unassigned_new_sense" as const, minutes: 6 }));
      const planId = await store.startLearningDay(seq, tasks);
      seq += 1;
      for (const s of senses) {
        await recordAnswer(store, {
          taskId: `${planId}:learn:${s}`,
          attemptOrdinal: 1,
          exercise: typedEx(s),
          phase: "initial",
          response: { kind: "typed", text: LEMMAS[s]! },
          confidence: "knew",
          aided: false,
          operationId: crypto.randomUUID(),
        });
        await finishTask(store, planId, `learn:${s}`);
      }
      await store.markDayAssessed(planId);
      rows.push(...(seq === 1 ? ["a", "b"] : ["c"]).map((s) => row(seq, s, CAT, { planId })));
      now += 86_400_000;
    }
    store.listSpellingErrors = async () => ({ recent: rows, counts: [] });
    return Object.assign(store, { advance: (ms: number) => (now += ms) });
  }

  it("adds spelling tasks when the lemma lookup is given, from Today and from the next-day button", async () => {
    const fromToday = await history();
    const today = await planCurrent(fromToday, [], () => true, undefined, lemmaOf);
    expect(today.tasks.map((x) => x.taskId)).toEqual([`spell:${CAT}:a+b+c+d`]);
    expect(today.tasks[0]?.kind).toBe("spelling_practice");

    const fromButton = await history();
    const current = await fromButton.getCurrentPlan();
    expect(current?.assessedAt).not.toBeNull();
    const next = await startNextLearningDay(fromButton, [], () => true, undefined, lemmaOf);
    expect(next.tasks.map((x) => x.taskId)).toEqual([`spell:${CAT}:a+b+c+d`]);
  });

  it("plans no spelling task without the lookup, or when a spelling read fails", async () => {
    const store = await history();
    expect((await planCurrent(store, [], () => true)).tasks).toEqual([]);
    const failing = await history();
    failing.listSpellingErrors = async () => {
      throw new Error("offline");
    };
    expect((await planCurrent(failing, [], () => true, undefined, lemmaOf)).tasks).toEqual([]);
  });

  it("never carries a spelling task to the next calendar day", async () => {
    const store = await history();
    const today = await planCurrent(store, [], () => true, undefined, lemmaOf);
    expect(today.tasks.map((x) => x.status)).toEqual(["pending"]);
    store.advance(86_400_000);
    const next = await planCurrent(store, [], () => true);
    expect(next.id).not.toBe(today.id);
    expect(next.tasks).toEqual([]);
  });
});
