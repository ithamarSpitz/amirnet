// Game tasks of a learning day: `game:<mechanic>:<senseId>+<senseId>+...`. The task id holds
// only the mechanic and the words; the items are rebuilt from sense data and a seed, so
// the same id, senses and seed always give the same items.
import type { GrammarRule } from "../content/grammar";
import type { ClozeSense } from "../learning/generatedItems";
import {
  genMemory,
  genOrder,
  genSort,
  genTiles,
  type GameItem,
  type OrderItem,
  type TilesItem,
} from "./gameItems";

export type GameMechanic = "memory" | "sort" | "order" | "tiles";
export type GameSkill = "vocabulary" | "grammar";

export const GAME_MINUTES = 3;
const MECHANICS: readonly string[] = ["memory", "sort", "order", "tiles"];

export function skillOfMechanic(mechanic: GameMechanic): GameSkill {
  return mechanic === "memory" || mechanic === "tiles" ? "vocabulary" : "grammar";
}

/** The mechanic and sense ids of a game task id, or null for any other id. */
export function parseGameTask(taskId: string): { mechanic: GameMechanic; senseIds: string[] } | null {
  const m = /^game:([a-z]+):(.+)$/.exec(taskId);
  if (!m || !MECHANICS.includes(m[1] as string)) return null;
  const senseIds = (m[2] as string).split("+").filter((x) => x !== "");
  if (senseIds.length === 0) return null;
  return { mechanic: m[1] as GameMechanic, senseIds };
}

const RULE_TOKEN = /^rx\.([a-z]{2}-g\d{2}-[a-z]+(?:-[a-z]+)*)\.(\d+)$/;

/** The token of a rule example in a game id: no `:` or `+` inside (`rx.<ruleId>.<n>`). */
export function ruleToken(ruleId: string, n: number): string {
  return `rx.${ruleId}.${n}`;
}

/** The rule and example number of a game token, or null for a sense id. */
export function parseRuleToken(id: string): { ruleId: string; n: number } | null {
  const m = RULE_TOKEN.exec(id);
  return m ? { ruleId: m[1] as string, n: Number(m[2]) } : null;
}

/**
 * The order-game sense for a rule example token, or undefined when the rule or example is
 * unknown. The Hebrew title stands in for the gloss; the rule id for the lemma.
 */
export function ruleTokenSense(id: string, rules: GrammarRule[]): ClozeSense | undefined {
  const token = parseRuleToken(id);
  if (!token) return undefined;
  const rule = rules.find((r) => r.id === token.ruleId);
  const example = rule?.examples[token.n];
  if (!rule || example === undefined) return undefined;
  return { id, lemma: rule.id, pos: "rule", gloss: rule.title, example };
}

/** Example sentences of a rule that fit the order game (6-12 words, no comma), as tokens. */
export function orderTokensOfRule(rule: GrammarRule): string[] {
  return rule.examples.flatMap((example, n) => {
    if (example.includes(",")) return [];
    const words = example.split(" ").filter((w) => w !== "").length;
    return words >= 6 && words <= 12 ? [ruleToken(rule.id, n)] : [];
  });
}

const ORDER_MAX = 3;
const ORDER_MIN = 2;
const TILES_ITEMS = 3;

function perSense<I extends OrderItem | TilesItem>(
  senses: ClozeSense[],
  seed: string,
  gen: (s: ClozeSense, seed: string) => I | null,
): I[] {
  const out: I[] = [];
  for (const s of senses) {
    const item = gen(s, `${seed}|${s.id}`);
    if (item) out.push(item);
  }
  return out;
}

/** The items of a game made from these senses (in task order), or [] when it cannot be made. */
function build(mechanic: GameMechanic, senses: ClozeSense[], seed: string): GameItem[] {
  switch (mechanic) {
    case "memory": {
      const item = genMemory(senses, seed);
      return item ? [item] : [];
    }
    case "sort": {
      const item = genSort(senses, seed);
      return item ? [item] : [];
    }
    case "order": {
      const items = perSense(senses, seed, genOrder).slice(0, ORDER_MAX);
      return items.length >= ORDER_MIN ? items : [];
    }
    case "tiles": {
      const items = perSense(senses, seed, genTiles).slice(0, TILES_ITEMS);
      return items.length === TILES_ITEMS ? items : [];
    }
  }
}

/**
 * Rebuild the items of a game task from sense data. Every sense of the id must be in
 * `senses`; an unknown id, a missing sense or data that no longer allows the game give [].
 */
export function gameItemsForTask(taskId: string, senses: ClozeSense[], seed: string): GameItem[] {
  const parsed = parseGameTask(taskId);
  if (!parsed) return [];
  const ordered: ClozeSense[] = [];
  for (const id of parsed.senseIds) {
    const s = senses.find((x) => x.id === id);
    if (!s) return [];
    ordered.push(s);
  }
  return build(parsed.mechanic, ordered, seed);
}

/**
 * Choose the words of a game of one mechanic from a pool (best candidates first) and return
 * its task id, or null when the pool does not allow the game.
 */
export function planGameTaskId(mechanic: GameMechanic, pool: ClozeSense[], seed: string): string | null {
  let ids: string[];
  switch (mechanic) {
    case "memory":
    case "sort": {
      const item = mechanic === "memory" ? genMemory(pool, seed) : genSort(pool, seed);
      ids = item ? item.senseIds : [];
      break;
    }
    default:
      // The id part of the item id: the sense id, or the token of a rule example.
      ids = build(mechanic, pool, seed).map((i) => i.id.slice(`gen:game:${mechanic}:`.length));
  }
  return ids.length === 0 ? null : `game:${mechanic}:${ids.join("+")}`;
}
