export const THEME_COUNTRIES = ["switzerland", "england", "italy", "japan"] as const;
export type ThemeCountry = (typeof THEME_COUNTRIES)[number];

export function themeCountry(id: string | null | undefined): ThemeCountry {
  return THEME_COUNTRIES.find((c) => c === id) ?? "switzerland";
}

/** The palette follows the journey: the data attribute selects the country's colours. */
export function applyCountryTheme(
  id: string | null | undefined,
  root: HTMLElement = document.documentElement,
): ThemeCountry {
  const country = themeCountry(id);
  root.dataset.country = country;
  return country;
}
