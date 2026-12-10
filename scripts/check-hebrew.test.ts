import { describe, expect, it } from "vitest";
import { findHebrewViolations, isAllowedHebrewPath } from "./check-hebrew.ts";

const heb = String.fromCodePoint(0x05d0, 0x05d1);

describe("isAllowedHebrewPath", () => {
  it("allows Hebrew resource locations", () => {
    expect(isAllowedHebrewPath("src/locales/he/common.json")).toBe(true);
    expect(isAllowedHebrewPath("content/countries/japan/he/story.json")).toBe(true);
  });
  it("rejects other paths", () => {
    for (const p of [
      "src/App.tsx",
      "docs/spec/01-scope-and-constraints.md",
      "content/he.json",
      "src/locales/hebrew/x.json",
    ]) {
      expect(isAllowedHebrewPath(p)).toBe(false);
    }
  });
});

describe("findHebrewViolations", () => {
  const content = `one\ntwo\nthree ${heb}\nfour`;
  it("reports the first line with Hebrew", () => {
    expect(findHebrewViolations([{ path: "a.md", content }])).toEqual([
      { path: "a.md", line: 3 },
    ]);
  });
  it("ignores allowed paths", () => {
    expect(
      findHebrewViolations([{ path: "src/locales/he/a.json", content }]),
    ).toEqual([]);
  });
  it("returns empty for English-only input", () => {
    expect(findHebrewViolations([{ path: "a.md", content: "hello\nworld" }])).toEqual([]);
  });
});
