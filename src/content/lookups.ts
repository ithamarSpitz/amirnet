import type { SenseOf, ShowsWord } from "../learning/planToday.ts";
import type { LemmaOf } from "../learning/spellingPractice.ts";
import { sensesShownBy } from "../learning/taskExercises.ts";
import { knownCountryPacks, registryVersion } from "./packRegistry.ts";
import { loadSamplePack, type SamplePack } from "./samplePack.ts";

type ItemKindOf = (id: string) => "choice" | "match" | "typed" | null;

type Lookups = {
  shows: ShowsWord;
  lemmas: LemmaOf;
  senses: SenseOf;
  itemKinds: ItemKindOf;
};

let cached: { version: number; lookups: Lookups } | null = null;

function build(): Lookups {
  const packs: SamplePack[] = [loadSamplePack(), ...knownCountryPacks()];
  const allSenses = packs.flatMap((p) => p.senses);
  const lemmas = new Map(allSenses.map((s) => [s.id, s.lemma]));
  const senses = new Map(allSenses.map((s) => [s.id, s]));
  const kinds = new Map(packs.flatMap((p) => p.exercises).map((e) => [e.id, e.kind]));
  const memo = new Map<string, string[]>();
  return {
    lemmas: (id) => lemmas.get(id),
    senses: (id) => senses.get(id),
    itemKinds: (id) => kinds.get(id) ?? null,
    shows: (taskId) => {
      let result = memo.get(taskId);
      if (!result) {
        const all = new Set<string>();
        for (const p of packs) for (const id of sensesShownBy(taskId, p.exercises, allSenses)) all.add(id);
        result = [...all];
        memo.set(taskId, result);
      }
      return result;
    },
  };
}

// Rebuilt whenever a country pack is registered, so the lookups cover every pack loaded.
function lookups(): Lookups {
  const version = registryVersion();
  if (!cached || cached.version !== version) cached = { version, lookups: build() };
  return cached.lookups;
}

/** Lemma by sense id over every pack the app has loaded (spelling tasks need the words). */
export function contentLemmas(): LemmaOf {
  return (id) => lookups().lemmas(id);
}

/** Exercise kind by item id over every pack the app has loaded (word-skill statuses). */
export function contentItemKinds(): ItemKindOf {
  return (id) => lookups().itemKinds(id);
}

/** Sense data (with example and gloss) by id over every pack the app has loaded (games). */
export function contentSenses(): SenseOf {
  return (id) => lookups().senses(id);
}

/**
 * The default exposure lookup for the plan (DEC-35 item 04): every pack the app has
 * loaded (the sample pack and each loaded country pack). A sense's exercises live in its
 * own pack, so each pack is read on its own and the results joined.
 */
export function contentShows(): ShowsWord {
  return (taskId) => lookups().shows(taskId);
}
