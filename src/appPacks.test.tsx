// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "./data/memoryStore.ts";
import App from "./App.tsx";
import { t } from "./i18n/index.ts";

const control = vi.hoisted(() => ({
  gate: null as Promise<void> | null,
  failures: 0,
  failFor: null as string | null,
  asked: [] as string[],
  // Per-country gates: that country's chunk waits for its promise.
  gates: {} as Record<string, Promise<void>>,
}));

// A stand-in for Play that records an unlock through the store it gets, and counts clicks
// in its own state so a test can tell whether it stayed mounted.
vi.mock("./screens/Play.tsx", async (importOriginal) => {
  const { useState } = await import("react");
  const actual = await importOriginal<typeof import("./screens/Play.tsx")>();
  function FakePlay(props: Parameters<typeof actual.Play>[0]) {
    const [clicks, setClicks] = useState(0);
    return (
      <button
        type="button"
        onClick={() => {
          setClicks((n) => n + 1);
          void props.store.recordUnlock("switzerland");
        }}
      >
        fake-unlock {clicks}
      </button>
    );
  }
  return { ...actual, Play: FakePlay };
});

vi.mock("./content/countryPackLoader.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./content/countryPackLoader.ts")>();
  return {
    ...actual,
    loadCountryPackAsync: async (
      id: Parameters<typeof actual.loadCountryPackAsync>[0],
      options: { includePending: boolean },
    ) => {
      control.asked.push(id);
      await control.gate;
      await control.gates[id];
      if (control.failFor === id && control.failures > 0) {
        control.failures -= 1;
        throw new Error("offline");
      }
      if (control.failFor === null && control.failures > 0) {
        control.failures -= 1;
        throw new Error("offline");
      }
      return actual.loadCountryPackAsync(id, options);
    },
  };
});

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  window.location.hash = "";
  control.gate = null;
  control.failures = 0;
  control.failFor = null;
  control.asked = [];
  control.gates = {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function setHash(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

async function readyStore() {
  const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
  await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
  return store;
}

describe("App waits for country packs", () => {
  it("shows a loading state, no empty content and no [[ markers, until the pack has loaded", async () => {
    let release: () => void = () => {};
    control.gate = new Promise<void>((r) => {
      release = r;
    });
    const store = await readyStore();
    const { container } = render(<App store={store} />);
    expect((await screen.findAllByRole("status")).length).toBeGreaterThan(0);
    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
    expect(container.textContent).not.toContain("[[");
    expect(control.asked).toEqual(["switzerland"]);
    await act(async () => {
      release();
      await control.gate;
    });
    expect(await screen.findByText(t("today.fatigue.question"))).toBeTruthy();
    expect(container.textContent).not.toContain("[[");
    // Only Switzerland is open, so no other country's content was fetched.
    expect(new Set(control.asked)).toEqual(new Set(["switzerland"]));
  });

  it("shows an error with a retry when the pack fails to load, and recovers", async () => {
    control.failures = 1;
    const store = await readyStore();
    render(<App store={store} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(t("app.error"));
    fireEvent.click(screen.getByRole("button", { name: t("app.retry") }));
    expect(await screen.findByText(t("today.fatigue.question"))).toBeTruthy();
  });

  it.each(["journal", "progress", "dictionary", "notebook", "play", "diagnosis"])(
    "holds #%s on a loading state, with no [[ markers, until the packs have loaded",
    async (name) => {
      let release: () => void = () => {};
      control.gate = new Promise<void>((r) => {
        release = r;
      });
      window.location.hash = `#${name}`;
      const store = await readyStore();
      const { container } = render(<App store={store} />);
      const loading = await screen.findByRole("status");
      expect(loading.textContent).toBe(t("app.loading"));
      expect(container.textContent).not.toContain("[[");
      await act(async () => {
        release();
        await control.gate;
      });
      await waitFor(() => expect(screen.queryByText(t("app.loading"))).toBeNull());
      expect(screen.queryByRole("alert")).toBeNull();
      expect(container.textContent).not.toContain("[[");
    },
  );

  it.each(["today", "journal", "dictionary"])(
    "on a cold start, holds #%s until the unlocks are read and every open country has loaded",
    async (name) => {
      const store = await readyStore();
      await store.recordUnlock("switzerland");
      const realList = store.listUnlocks.bind(store);
      let releaseList: () => void = () => {};
      const listGate = new Promise<void>((r) => {
        releaseList = r;
      });
      store.listUnlocks = async () => {
        await listGate;
        return realList();
      };
      let releaseEngland: () => void = () => {};
      control.gates.england = new Promise<void>((r) => {
        releaseEngland = r;
      });
      window.location.hash = `#${name}`;
      const { container } = render(<App store={store} />);
      // Switzerland has loaded, but the unlocks are still being read.
      await waitFor(() => expect(control.asked).toContain("switzerland"));
      expect((await screen.findByRole("status")).textContent).toBe(t("app.loading"));
      await act(async () => {
        releaseList();
        await listGate;
      });
      // England is open now; its chunk is still downloading.
      await waitFor(() => expect(control.asked).toContain("england"));
      expect(screen.getByRole("status").textContent).toBe(t("app.loading"));
      expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
      expect(screen.queryByText(t("journal.content.notReady"))).toBeNull();
      expect(container.textContent).not.toContain("[[");
      await act(async () => {
        releaseEngland();
        await control.gates.england;
      });
      await waitFor(() => expect(screen.queryByText(t("app.loading"))).toBeNull());
      expect(screen.queryByText(t("journal.content.notReady"))).toBeNull();
      expect(container.textContent).not.toContain("[[");
      if (name === "journal") {
        expect(screen.getByTestId("country-england").getAttribute("data-state")).toBe("active");
      }
    },
  );

  it("keeps Play mounted while a newly unlocked country loads; Today and the Journal wait for it", async () => {
    const store = await readyStore();
    window.location.hash = "#play/learn%3Aremote";
    const { container } = render(<App store={store} />);
    let releaseEngland: () => void = () => {};
    control.gates.england = new Promise<void>((r) => {
      releaseEngland = r;
    });
    fireEvent.click(await screen.findByRole("button", { name: "fake-unlock 0" }));
    await waitFor(() => expect(control.asked).toContain("england"));
    // Play stays on screen (its state is kept) while England's chunk downloads.
    expect(screen.getByRole("button", { name: "fake-unlock 1" })).toBeTruthy();

    await setHash("#journal");
    expect((await screen.findByRole("status")).textContent).toBe(t("app.loading"));
    expect(screen.queryByText(t("journal.content.notReady"))).toBeNull();
    expect(screen.queryByTestId("country-england")).toBeNull();

    await setHash("#today");
    expect((await screen.findByRole("status")).textContent).toBe(t("app.loading"));
    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();

    await act(async () => {
      releaseEngland();
      await control.gates.england;
    });
    expect(await screen.findByText(t("today.fatigue.question"))).toBeTruthy();
    expect(container.textContent).not.toContain("[[");

    await setHash("#journal");
    await waitFor(() =>
      expect(screen.getByTestId("country-england").getAttribute("data-state")).toBe("active"),
    );
    expect(screen.queryByText(t("journal.content.notReady"))).toBeNull();
  });

  it("shows an error with a retry when a later country fails after the first packs loaded", async () => {
    const store = await readyStore();
    render(<App store={store} />);
    expect(await screen.findByText(t("today.fatigue.question"))).toBeTruthy();
    await setHash("#play/learn%3Aremote");
    control.failFor = "england";
    control.failures = 1;
    fireEvent.click(await screen.findByRole("button", { name: "fake-unlock 0" }));
    await waitFor(() => expect(control.asked).toContain("england"));
    await setHash("#today");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(t("app.error"));
    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: t("app.retry") }));
    expect(await screen.findByText(t("today.fatigue.question"))).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not wait for packs on screens that do not show content", async () => {
    control.gate = new Promise<void>(() => {});
    window.location.hash = "#settings";
    const store = await readyStore();
    render(<App store={store} />);
    expect(await screen.findByText(t("setup.title"))).toBeTruthy();
  });
});
