import { ROUTE } from "./route.ts";
import type { SamplePack } from "./samplePack.ts";

/**
 * Country packs the app has loaded so far. Lookups over "every pack the app can show"
 * (contentLemmas and friends) read from here, so they cover whatever the shell loaded.
 * A country that loaded with no content is remembered as null.
 */
const loaded = new Map<string, SamplePack | null>();
let version = 0;
let fallback: ((countryId: string) => SamplePack | null) | null = null;

export function registerCountryPack(countryId: string, pack: SamplePack | null): void {
  if (loaded.get(countryId) === pack && loaded.has(countryId)) return;
  loaded.set(countryId, pack);
  version += 1;
}

/**
 * Tests and node scripts have no shell loading packs: they set a synchronous source that
 * answers for countries nothing registered. The app never sets one.
 */
export function setPackFallback(source: ((countryId: string) => SamplePack | null) | null): void {
  fallback = source;
  version += 1;
}

export function registryVersion(): number {
  return version;
}

export function knownCountryPacks(): SamplePack[] {
  const packs: SamplePack[] = [];
  for (const id of ROUTE) {
    const pack = loaded.has(id) ? loaded.get(id) : (fallback?.(id) ?? null);
    if (pack) packs.push(pack);
  }
  return packs;
}
