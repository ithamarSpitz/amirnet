import { describe, expect, it } from "vitest";
import type { ClozeSense } from "../learning/generatedItems";
import type { GrammarRule } from "../content/grammar";
import { gameItemsForTask, orderTokensOfRule, parseGameTask, parseRuleToken, planGameTaskId, ruleToken, ruleTokenSense } from "./gameTasks";
import { sensesShownBy } from "../learning/taskExercises";

function sense(id: string, lemma: string, pos: string, example?: string): ClozeSense {
  return { id, lemma, pos, gloss: `g-${lemma}`, example: example ?? `The ${lemma} is here with us today now` };
}
const pool: ClozeSense[] = [
  sense("a", "table", "noun"),
  sense("b", "run", "verb"),
  sense("c", "quick", "adjective"),
  sense("d", "slowly", "adverb"),
  sense("e", "river", "noun"),
  sense("f", "jump", "verb"),
  sense("g", "tall", "adjective"),
  sense("h", "often", "adverb"),
];

describe("parseGameTask", () => {
  it("reads the mechanic and senses, and rejects other ids", () => {
    expect(parseGameTask("game:order:a+b")).toEqual({ mechanic: "order", senseIds: ["a", "b"] });
    expect(parseGameTask("game:chess:a")).toBeNull();
    expect(parseGameTask("learn:a")).toBeNull();
    expect(parseGameTask("game:memory:")).toBeNull();
  });
});

describe("gameItemsForTask", () => {
  it("builds one memory item, one sort item, order items and three tiles", () => {
    const memory = gameItemsForTask("game:memory:a+b+c+d+e", pool, "s");
    expect(memory).toHaveLength(1);
    expect(memory[0]?.mechanic).toBe("memory");
    const sort = gameItemsForTask("game:sort:a+b+c+d+e+f+g+h", pool, "s");
    expect(sort.map((i) => i.mechanic)).toEqual(["sort"]);
    const order = gameItemsForTask("game:order:a+b+c", pool, "s");
    expect(order.map((i) => i.senseIds)).toEqual([["a"], ["b"], ["c"]]);
    const tiles = gameItemsForTask("game:tiles:a+b+c", pool, "s");
    expect(tiles.map((i) => i.mechanic)).toEqual(["tiles", "tiles", "tiles"]);
  });
  it("is deterministic for a seed", () => {
    expect(gameItemsForTask("game:tiles:a+b+c", pool, "s")).toEqual(gameItemsForTask("game:tiles:a+b+c", pool, "s"));
  });
  it("gives [] for unknown ids, missing senses and data that does not allow the game", () => {
    expect(gameItemsForTask("learn:a", pool, "s")).toEqual([]);
    expect(gameItemsForTask("game:chess:a+b", pool, "s")).toEqual([]);
    expect(gameItemsForTask("game:tiles:a+b+zzz", pool, "s")).toEqual([]);
    expect(gameItemsForTask("game:tiles:a+b", pool, "s")).toEqual([]);
    expect(gameItemsForTask("game:memory:a+b", pool, "s")).toEqual([]);
    expect(gameItemsForTask("game:order:a", pool, "s")).toEqual([]);
  });
});

describe("planGameTaskId", () => {
  it("picks words in pool order and round-trips through gameItemsForTask", () => {
    for (const m of ["memory", "sort", "order", "tiles"] as const) {
      const id = planGameTaskId(m, pool, "s");
      expect(id).not.toBeNull();
      expect(gameItemsForTask(id as string, pool, "s").length).toBeGreaterThan(0);
    }
    expect(planGameTaskId("tiles", pool.slice(0, 2), "s")).toBeNull();
  });
});

describe("rule example tokens in order games", () => {
  const rule: GrammarRule = {
    id: "ch-g01-a",
    unitId: "ch-g01",
    stage: 1,
    title: "title",
    body: "body",
    examples: ["Too short.", "The old bridge was built long before the town."],
    exerciseIds: [],
  };
  const token = ruleToken(rule.id, 1);

  it("round-trips a token and finds the examples that fit the order rules", () => {
    expect(token).toBe("rx.ch-g01-a.1");
    expect(parseRuleToken(token)).toEqual({ ruleId: "ch-g01-a", n: 1 });
    expect(parseRuleToken("a")).toBeNull();
    expect(orderTokensOfRule(rule)).toEqual([token]);
    expect(orderTokensOfRule({ ...rule, examples: ["a b c d e f, g", rule.examples[1]] })).toEqual([token]);
  });

  it("resolves a token to a rule sentence and builds an item that is evidence for the rule", () => {
    const sentence = ruleTokenSense(token, [rule]);
    expect(sentence?.example).toBe(rule.examples[1]);
    expect(ruleTokenSense("rx.ch-g01-zzz.0", [rule])).toBeUndefined();
    const id = planGameTaskId("order", [pool[0] as ClozeSense, sentence as ClozeSense], "s");
    expect(id).toBe(`game:order:a+${token}`);
    expect(parseGameTask(id as string)?.senseIds).toEqual(["a", token]);
    const items = gameItemsForTask(id as string, [pool[0] as ClozeSense, sentence as ClozeSense], "s");
    expect(items.map((i) => i.id)).toEqual(["gen:game:order:a", `gen:game:order:${token}`]);
    expect(items[1]?.senseIds).toEqual(["rule:ch-g01-a"]);
    expect(items[0]?.senseIds).toEqual(["a"]);
  });

  it("shows the rule, not a word, for a token", () => {
    expect(sensesShownBy(`game:order:a+${token}`, [], [])).toEqual(["a", "rule:ch-g01-a"]);
  });
});
