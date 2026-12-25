import { afterEach, describe, expect, it, vi } from "vitest";
import { COUNTRY_FILES, loadCountryPackAsync } from "./countryPackLoader";
import { loadCountryPack } from "./countryPackSync";
import { ROUTE } from "./route";

const options = { includePending: false };

describe("loadCountryPackAsync", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("has a separate loader for every country on the route", () => {
    expect(Object.keys(COUNTRY_FILES).sort()).toEqual([...ROUTE].sort());
  });

  it.each([...ROUTE])("loads %s on demand, the same pack as the synchronous loader", async (id) => {
    const pack = await loadCountryPackAsync(id, options);
    expect(pack).toEqual(loadCountryPack(id, options));
    expect(pack?.countryId).toBe(id);
  });

  it("loads only the asked country's files, and each country once", async () => {
    const loaders = Object.fromEntries(
      ROUTE.map((id) => [id, vi.spyOn(COUNTRY_FILES, id)]),
    ) as Record<(typeof ROUTE)[number], ReturnType<typeof vi.spyOn>>;
    // Pending content is its own cache key, so this is a first load for "japan".
    await loadCountryPackAsync("japan", { includePending: true });
    await loadCountryPackAsync("japan", { includePending: true });
    expect(loaders.japan).toHaveBeenCalledTimes(1);
    for (const id of ROUTE.filter((x) => x !== "japan")) expect(loaders[id]).not.toHaveBeenCalled();
  });

  it("does not cache a failed load, so a retry asks again", async () => {
    const spy = vi.spyOn(COUNTRY_FILES, "italy").mockRejectedValueOnce(new Error("offline"));
    const flaky = { includePending: true };
    await expect(loadCountryPackAsync("italy", flaky)).rejects.toThrow("offline");
    const pack = await loadCountryPackAsync("italy", flaky);
    expect(pack?.countryId).toBe("italy");
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
