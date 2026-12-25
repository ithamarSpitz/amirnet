import { loadCountryPackFromFiles, type CountryContentFiles } from "./countryPack.ts";
import { registerCountryPack } from "./packRegistry.ts";
import { ROUTE, type CountryId } from "./route.ts";
import type { SamplePack } from "./samplePack.ts";

/** One dynamic import per country, so each country's content is its own chunk. */
export const COUNTRY_FILES: Record<CountryId, () => Promise<{ default: CountryContentFiles }>> = {
  switzerland: () => import("./countryFiles/switzerland.ts"),
  england: () => import("./countryFiles/england.ts"),
  italy: () => import("./countryFiles/italy.ts"),
  japan: () => import("./countryFiles/japan.ts"),
};

const cache = new Map<string, Promise<SamplePack | null>>();

/**
 * Loads one country's pack on demand (the same pack loadCountryPackFromFiles builds from
 * the repository files). Each country loads once; a failed load is not cached, so a retry
 * asks again. The pack is also registered for the content lookups.
 */
export function loadCountryPackAsync(
  countryId: CountryId,
  options: { includePending: boolean },
): Promise<SamplePack | null> {
  const key = `${countryId}|${options.includePending}`;
  const known = cache.get(key);
  if (known) return known;
  const loading = COUNTRY_FILES[countryId]().then(
    (module) => {
      const pack = loadCountryPackFromFiles(module.default, countryId, options);
      registerCountryPack(countryId, pack);
      return pack;
    },
    (error: unknown) => {
      cache.delete(key);
      throw error;
    },
  );
  cache.set(key, loading);
  return loading;
}

export function isCountryId(id: string): id is CountryId {
  return (ROUTE as readonly string[]).includes(id);
}
