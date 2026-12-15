export const ROUTE = ["switzerland", "england", "italy", "japan"] as const;

export type CountryId = (typeof ROUTE)[number];

/** Route prefix of open countries: Switzerland always, then each next country once the one before it is unlocked. */
export function openCountries(unlocks: readonly { countryId: string }[]): CountryId[] {
  const unlocked = new Set(unlocks.map((u) => u.countryId));
  const open: CountryId[] = [ROUTE[0]];
  for (let i = 1; i < ROUTE.length; i += 1) {
    if (!unlocked.has(ROUTE[i - 1]!)) break;
    open.push(ROUTE[i]!);
  }
  return open;
}
