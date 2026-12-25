/**
 * Synchronous, eager loading of every country's content. Only tests and node scripts use
 * this (the journey simulation, the content validators): the app itself loads one country
 * at a time through countryPackLoader.ts, so none of this JSON ships in the entry chunk.
 */
import {
  countryPackProblemsFromFiles,
  loadCountryPackFromFiles,
  type CountryPackFiles,
} from "./countryPack.ts";
import type { SamplePack } from "./samplePack.ts";
import ngslRaw from "../../content/sources/ngsl-1.2-stats.csv?raw";
import nawlRaw from "../../content/sources/nawl-1.2-stats.csv?raw";

export const repositoryFiles: CountryPackFiles = {
  batches: import.meta.glob("../../content/countries/*/batches/*.json", {
    eager: true,
    import: "default",
  }),
  hebrew: import.meta.glob("../../content/countries/*/he/*.json", {
    eager: true,
    import: "default",
  }),
  stories: import.meta.glob("../../content/countries/*/story.json", {
    eager: true,
    import: "default",
  }),
  grammar: import.meta.glob("../../content/countries/*/grammar/*.json", {
    eager: true,
    import: "default",
  }),
  sources: { "NGSL 1.2": ngslRaw, "NAWL 1.2": nawlRaw },
};

export function loadCountryPack(
  countryId: string,
  options: { includePending: boolean },
): SamplePack | null {
  return loadCountryPackFromFiles(repositoryFiles, countryId, options);
}

export function countryPackProblems(countryId: string): string[] {
  return countryPackProblemsFromFiles(repositoryFiles, countryId);
}
