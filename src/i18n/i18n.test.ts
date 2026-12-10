import { describe, expect, it } from "vitest";
import auth from "../locales/he/auth.json";
import common from "../locales/he/common.json";
import nav from "../locales/he/nav.json";
import { findDuplicateKeys, t } from "./index";

describe("t", () => {
  it("reads common, auth and nav files", () => {
    expect(t("app.title")).toBe(common["app.title"]);
    expect(t("auth.title")).toBe(auth["auth.title"]);
    expect(t("nav.dictionary")).toBe(nav["nav.dictionary"]);
  });
  it("marks missing keys", () => {
    expect(t("x")).toBe("[[x]]");
  });
});

describe("findDuplicateKeys", () => {
  it("finds a shared key", () => {
    expect(findDuplicateKeys({ a: { k: "1", j: "2" }, b: { k: "3" } })).toEqual(["k"]);
  });
  it("returns [] when none", () => {
    expect(findDuplicateKeys({ a: { k: "1" }, b: { j: "3" } })).toEqual([]);
  });
  it("has no duplicates across real locale files", () => {
    expect(findDuplicateKeys({ common, auth, nav })).toEqual([]);
  });
});
