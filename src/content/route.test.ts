import { describe, expect, it } from "vitest";
import { openCountries, ROUTE } from "./route.ts";

describe("openCountries", () => {
  it("opens only Switzerland when there are no unlock records", () => {
    expect(ROUTE).toEqual(["switzerland", "england", "italy", "japan"]);
    expect(openCountries([])).toEqual(["switzerland"]);
  });

  it("opens England when Switzerland is unlocked", () => {
    expect(openCountries([{ countryId: "switzerland" }])).toEqual([
      "switzerland",
      "england",
    ]);
  });

  it("opens Italy when Switzerland and England are unlocked", () => {
    expect(
      openCountries([{ countryId: "switzerland" }, { countryId: "england" }]),
    ).toEqual(["switzerland", "england", "italy"]);
  });

  it("opens nothing extra for a later country unlock alone", () => {
    expect(openCountries([{ countryId: "england" }])).toEqual(["switzerland"]);
    expect(openCountries([{ countryId: "italy" }])).toEqual(["switzerland"]);
    expect(
      openCountries([{ countryId: "switzerland" }, { countryId: "italy" }]),
    ).toEqual(["switzerland", "england"]);
  });
});
