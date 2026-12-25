// Tests have no shell loading country packs, so they read every pack synchronously
// (the app loads one country at a time; see content/countryPackLoader.ts).
import { loadCountryPack } from "../content/countryPackSync.ts";
import { setPackFallback } from "../content/packRegistry.ts";
import type { SamplePack } from "../content/samplePack.ts";

const synced = new Map<string, SamplePack | null>();
setPackFallback((countryId) => {
  if (!synced.has(countryId)) {
    const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
    synced.set(countryId, loadCountryPack(countryId, { includePending }));
  }
  return synced.get(countryId) ?? null;
});
