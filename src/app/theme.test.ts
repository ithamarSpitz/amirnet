// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyCountryTheme, themeCountry } from "./theme.ts";

const css = readFileSync(resolve(import.meta.dirname, "../styles/theme.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const end = css.indexOf("}", start);
  const vars: Record<string, string> = {};
  for (const m of css.slice(start, end).matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    vars[m[1]!] = m[2]!.trim();
  }
  return vars;
}

const palettes: Record<string, Record<string, string>> = {};
const base = block(":root");
for (const id of ["switzerland", "england", "italy", "japan"]) {
  palettes[id] =
    id === "switzerland"
      ? base
      : { ...base, ...block(`:root[data-country="${id}"]`) };
}

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
function contrast(a: string, b: string): number {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe("country theme attribute", () => {
  it("sets the data attribute for each country", () => {
    for (const id of ["switzerland", "england", "italy", "japan"]) {
      applyCountryTheme(id);
      expect(document.documentElement.dataset.country).toBe(id);
    }
  });

  it("falls back to the default for unknown ids", () => {
    expect(themeCountry("atlantis")).toBe("switzerland");
    expect(themeCountry(undefined)).toBe("switzerland");
    applyCountryTheme("atlantis");
    expect(document.documentElement.dataset.country).toBe("switzerland");
  });
});

describe("palette contrast", () => {
  for (const [id, p] of Object.entries(palettes)) {
    it(`${id} keeps text contrast of at least 4.5:1`, () => {
      const nav = p["--navtext"]!;
      expect(contrast(p["--ink"]!, p["--bg"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#ffffff", p["--green"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nav, p["--side"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nav, p["--sideactive"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(nav, p["--sidehover"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#ffffff", p["--hero1"]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p["--muted"]!, p["--bg"]!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
