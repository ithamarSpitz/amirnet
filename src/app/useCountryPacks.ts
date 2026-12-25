import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadCountryPackAsync } from "../content/countryPackLoader.ts";
import { ROUTE, type CountryId } from "../content/route.ts";
import type { SamplePack } from "../content/samplePack.ts";

export type LoadedPacks = Partial<Record<CountryId, SamplePack>>;

export type CountryPacks =
  | { status: "loading" }
  | { status: "error"; retry(): void; loadedPacks: LoadedPacks }
  | { status: "ready"; loadedPacks: LoadedPacks; current: boolean };

/**
 * Loads the packs of the open countries (each one its own chunk) as soon as `open` is
 * known. It is "ready" once a first set has loaded; later, when another country opens,
 * `current` says whether the loaded packs cover every open country yet (until then the
 * shell keeps the countries whose packs have loaded). If none of the open countries has
 * content, the other countries are loaded too, as the shell has always read every country
 * to tell "no country content" (the sample pack) from "this country has none yet".
 */
export function useCountryPacks(open: readonly CountryId[], enabled: boolean): CountryPacks {
  const [loaded, setLoaded] = useState<Partial<Record<CountryId, SamplePack | null>>>({});
  const [ready, setReady] = useState(false);
  // The load (open countries + attempt) that failed; a new key or a retry clears it.
  const [failedLoad, setFailedLoad] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = open.join("+");
  const loadId = `${key}#${attempt}`;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
    const ask = (ids: readonly CountryId[]) =>
      Promise.all(ids.map(async (id) => [id, await loadCountryPackAsync(id, { includePending })] as const));
    (async () => {
      let results = await ask(openRef.current);
      if (results.every(([, pack]) => pack === null)) {
        const rest = ROUTE.filter((id) => !openRef.current.includes(id));
        results = [...results, ...(await ask(rest))];
      }
      return results;
    })().then(
      (results) => {
        if (cancelled) return;
        setLoaded((prev) => ({ ...prev, ...Object.fromEntries(results) }));
        setReady(true);
      },
      () => {
        if (!cancelled) setFailedLoad(loadId);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, enabled, attempt, loadId]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const loadedPacks = useMemo(() => {
    const result: LoadedPacks = {};
    for (const id of ROUTE) {
      const pack = loaded[id];
      if (pack) result[id] = pack;
    }
    return result;
  }, [loaded]);
  // `current`: every open country has loaded (otherwise an earlier set is still in use).
  const current = open.every((id) => id in loaded);

  const failed = failedLoad === loadId;
  // A failed load is reported even after a first set has loaded: packs that do not cover the
  // open countries must not be shown as if they did.
  if (failed && !current) return { status: "error", retry, loadedPacks };
  if (ready) return { status: "ready", loadedPacks, current };
  return { status: "loading" };
}
