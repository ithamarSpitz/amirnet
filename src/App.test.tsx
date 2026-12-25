// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CountryPackFiles } from "./content/countryPack.ts";
import { createMemoryStore } from "./data/memoryStore.ts";
import App from "./App.tsx";
import { t } from "./i18n/index.ts";

const { englandOverride, switzerlandHidden, fakeScreens } = vi.hoisted(() => ({
  englandOverride: { current: null as CountryPackFiles | null },
  switzerlandHidden: { current: false },
  fakeScreens: { current: false },
}));

// Stand-ins for Play and Diagnosis, used only by tests that set fakeScreens: Play records
// an unlock through the store it gets, and Diagnosis snapshots its exercises on mount the
// way the real screen does.
vi.mock("./screens/Play.tsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./screens/Play.tsx")>();
  return {
    ...actual,
    Play: (props: Parameters<typeof actual.Play>[0]) =>
      fakeScreens.current ? (
        <button type="button" onClick={() => void props.store.recordUnlock("switzerland")}>
          fake-unlock
        </button>
      ) : (
        <actual.Play {...props} />
      ),
  };
});

vi.mock("./screens/Diagnosis.tsx", async (importOriginal) => {
  const { useState } = await import("react");
  const actual = await importOriginal<typeof import("./screens/Diagnosis.tsx")>();
  function FakeDiagnosis(props: Parameters<typeof actual.Diagnosis>[0]) {
    const [ids] = useState(() => props.pack.exercises.map((e) => e.id));
    return <p data-testid="diagnosis-items">{ids.join(",")}</p>;
  }
  return {
    ...actual,
    Diagnosis: (props: Parameters<typeof actual.Diagnosis>[0]) =>
      fakeScreens.current ? <FakeDiagnosis {...props} /> : <actual.Diagnosis {...props} />,
  };
});

vi.mock("./content/countryPackLoader.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./content/countryPackLoader.ts")>();
  const { loadCountryPackFromFiles } = await import("./content/countryPack.ts");
  const { registerCountryPack } = await import("./content/packRegistry.ts");
  return {
    ...actual,
    loadCountryPackAsync: async (countryId: Parameters<typeof actual.loadCountryPackAsync>[0], options: { includePending: boolean }) => {
      if (countryId === "switzerland" && switzerlandHidden.current) {
        registerCountryPack(countryId, null);
        return null;
      }
      if (countryId === "england" && englandOverride.current) {
        const pack = loadCountryPackFromFiles(englandOverride.current, "england", options);
        registerCountryPack(countryId, pack);
        return pack;
      }
      return actual.loadCountryPackAsync(countryId, options);
    },
  };
});

function englandFiles(reviewStatus: "passed" | "pending_cross_provider"): CountryPackFiles {
  return {
    batches: {
      "/content/countries/england/batches/en-b01.json": {
        batchId: "en-b01",
        countryId: "england",
        version: 1,
        review_status: reviewStatus,
        source: { list: "NGSL 1.2", ranks: [1613, 1613] },
        coverage: [{ rank: 1613, lemma: "thameswalk", status: "included", senseIds: ["en-thameswalk"] }],
        senses: [{ id: "en-thameswalk", lemma: "thameswalk", pos: "n", example: "A thameswalk is long." }],
        rules: [],
        exercises: [
          {
            id: "en-b01-thameswalk-1",
            familyId: "fam-en-1",
            senseIds: ["en-thameswalk"],
            evidenceType: "recall",
            template: "type_word",
            prompt: "A ___ is long.",
            acceptedAnswers: ["thameswalk"],
          },
          {
            id: "en-b01-thameswalk-2",
            familyId: "fam-en-2",
            senseIds: ["en-thameswalk"],
            evidenceType: "comprehension",
            template: "choice",
            prompt: "What is thameswalk?",
            choices: ["a walk", "a car", "a desk", "a lamp"],
            answerIndex: 0,
          },
          {
            id: "en-b01-thameswalk-3",
            familyId: "fam-en-3",
            senseIds: ["en-thameswalk"],
            evidenceType: "recall",
            template: "type_word",
            prompt: "Another ___.",
            acceptedAnswers: ["thameswalk"],
          },
        ],
      },
    },
    hebrew: {
      "/content/countries/england/he/en-b01.json": {
        title: "England batch 1",
        glosses: { "en-thameswalk": "gloss-thameswalk" },
        rules: {},
        explanations: {},
      },
    },
    stories: {},
    sources: {
      "NGSL 1.2": "Lemma,SFI Rank\nthameswalk,1613\n",
      "NAWL 1.2": "Word,Rank\n",
    },
  };
}

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  englandOverride.current = null;
  switzerlandHidden.current = false;
  fakeScreens.current = false;
});

async function setHash(h: string) {
  await act(async () => {
    window.location.hash = h;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

async function finishSetup() {
  await screen.findByText(t("setup.title"));
  fireEvent.change(screen.getByLabelText(t("setup.weekday")), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText(t("setup.reminder")), { target: { value: "20:00" } });
  fireEvent.click(screen.getByRole("button", { name: t("setup.save") }));
  await screen.findByText(t("today.fatigue.question"));
}

describe("App", () => {
  it("renders an RTL Hebrew main with the title", () => {
    const { container } = render(<App />);
    const main = container.querySelector("main");
    expect(main?.getAttribute("dir")).toBe("rtl");
    expect(main?.getAttribute("lang")).toBe("he");
    expect(container.querySelector("h1")?.textContent).toBe(t("app.title"));
  });

  it("returns a visible marker for missing keys", () => {
    expect(t("missing.key")).toBe("[[missing.key]]");
  });

  it("shows the demo notice and Setup, then Today after saving", async () => {
    render(<App />);
    expect(screen.getByText(t("app.demo"))).toBeTruthy();
    await finishSetup();
  });

  it("shows each screen by hash and links every route", async () => {
    render(<App />);
    await finishSetup();
    expect(screen.getByRole("navigation", { name: t("app.nav") }).querySelectorAll("a")).toHaveLength(11);
    for (const [hash, key] of [
      ["#dictionary", "dictionary.title"],
      ["#notebook", "notebook.title"],
      ["#journal", "journal.title"],
      ["#diagnosis", "diagnosis.title"],
      ["#progress", "progress.title"],
      ["#fixes", "fixes.title"],
    ] as const) {
      await setHash(hash);
      await waitFor(() => expect(screen.getAllByText(t(key)).length).toBeGreaterThan(0));
    }
  });

  it("keeps the fatigue answer after visiting Play and returning to Today", async () => {
    render(<App />);
    await finishSetup();
    fireEvent.click(
      screen.getByRole("button", { name: t("today.fatigue.normal") }),
    );
    await screen.findByText(t("today.plan.explain"));

    fireEvent.click(screen.getByRole("link", { name: t("today.start") }));
    await setHash(window.location.hash);
    await screen.findByRole("button", { name: t("games.start") });

    await setHash("#today");
    await screen.findByText(t("today.plan.explain"));
    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
  });

  it("asks fatigue again after signing out and back in", async () => {
    const port = {
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    render(<App auth={{ port, initialSignedIn: true, redirectTo: "http://x/" }} />);
    await finishSetup();
    fireEvent.click(
      screen.getByRole("button", { name: t("today.fatigue.normal") }),
    );
    await screen.findByText(t("today.plan.explain"));

    fireEvent.click(screen.getByRole("button", { name: t("auth.signOut") }));
    await screen.findByRole("heading", { name: t("auth.title") });
    fireEvent.change(screen.getByLabelText(t("auth.email")), {
      target: { value: "learner@example.com" },
    });
    fireEvent.change(screen.getByLabelText(t("auth.password")), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("auth.signIn") }));

    await screen.findByText(t("today.fatigue.question"));
    expect(screen.queryByText(t("today.plan.explain"))).toBeNull();
  });

  it("clears every saved assessment session on sign-out", async () => {
    const port = {
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    localStorage.setItem("amirnet.assessment.account.diagnosis.2026-12-10", "{}");
    localStorage.setItem("amirnet.assessment.demo.diagnosis.2026-12-10", "{}");
    localStorage.setItem("unrelated.key", "kept");
    render(<App auth={{ port, initialSignedIn: true, redirectTo: "http://x/" }} />);
    await finishSetup();
    expect(localStorage.getItem("amirnet.assessment.account.diagnosis.2026-12-10")).toBe("{}");
    fireEvent.click(screen.getByRole("button", { name: t("auth.signOut") }));
    await screen.findByRole("heading", { name: t("auth.title") });
    expect(Object.keys(localStorage).filter((k) => k.startsWith("amirnet.assessment."))).toEqual([]);
    expect(localStorage.getItem("unrelated.key")).toBe("kept");
    localStorage.removeItem("unrelated.key");
  });

  it("clears saved games in progress on sign-out", async () => {
    const port = {
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    localStorage.setItem("amirnet.game.plan:game:tiles:a+b+c", "{}");
    localStorage.setItem("unrelated.key", "kept");
    render(<App auth={{ port, initialSignedIn: true, redirectTo: "http://x/" }} />);
    await finishSetup();
    fireEvent.click(screen.getByRole("button", { name: t("auth.signOut") }));
    await screen.findByRole("heading", { name: t("auth.title") });
    expect(Object.keys(localStorage).filter((k) => k.startsWith("amirnet.game."))).toEqual([]);
    expect(localStorage.getItem("unrelated.key")).toBe("kept");
    localStorage.removeItem("unrelated.key");
  });

  it("shows the sign-up form signed out at #signup", async () => {
    const port = {
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    const signUp = { signUp: async () => ({ data: null, error: null }) };
    window.location.hash = "#signup";
    render(<App auth={{ port, initialSignedIn: false, redirectTo: "http://x/", signUp }} />);
    expect(screen.getByRole("button", { name: t("signup.submit") })).toBeTruthy();
    await setHash("#");
    expect(screen.getByRole("link", { name: t("nav.signUp") })).toBeTruthy();
  });

  it("opens the Writing screen from the nav with IndexedDB available", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    render(<App />);
    await finishSetup();
    fireEvent.click(screen.getByRole("link", { name: t("nav.writing") }));
    await setHash(window.location.hash);
    expect(await screen.findByLabelText(t("writing.editor.label"))).toBeTruthy();
  });

  it("shows the Writing error state without IndexedDB and keeps the app working", async () => {
    vi.stubGlobal("indexedDB", undefined);
    render(<App />);
    await finishSetup();
    await setHash("#writing");
    await screen.findByText(t("writing.status.error"));
    await setHash("#journal");
    await waitFor(() => expect(screen.getAllByText(t("journal.title")).length).toBeGreaterThan(0));
  });

  it("opens Simulation and Readiness from the nav in demo mode", async () => {
    render(<App simBank={null} />);
    await finishSetup();
    fireEvent.click(screen.getByRole("link", { name: t("nav.simulation") }));
    await setHash(window.location.hash);
    expect(await screen.findByText(t("simulation.unavailable"))).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: t("nav.readiness") }));
    await setHash(window.location.hash);
    expect(await screen.findByRole("heading", { name: t("readiness.title") })).toBeTruthy();
  });

  it("serves a passed England batch only when England is open, and never a pending one", async () => {
    const setupSettings = {
      examDate: null,
      simulationWeekday: 5,
      reminderTime: "20:00",
    };

    // 1. Passed England batch, but Switzerland is not unlocked -> England is not served.
    englandOverride.current = englandFiles("passed");
    const lockedStore = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await lockedStore.saveSettings(setupSettings);
    window.location.hash = "#dictionary";
    render(<App store={lockedStore} />);
    const search1 = await screen.findByLabelText(t("dictionary.search"));
    fireEvent.change(search1, { target: { value: "thameswalk" } });
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();
    cleanup();

    // 2. Passed England batch, and Switzerland is unlocked -> England is served.
    const openStore = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await openStore.saveSettings(setupSettings);
    await openStore.recordUnlock("switzerland");
    window.location.hash = "#dictionary";
    render(<App store={openStore} />);
    const search2 = await screen.findByLabelText(t("dictionary.search"));
    fireEvent.change(search2, { target: { value: "thameswalk" } });
    expect(await screen.findByText("thameswalk")).toBeTruthy();
    cleanup();

    // 3. Pending England batch, even when Switzerland is unlocked -> never served.
    englandOverride.current = englandFiles("pending_cross_provider");
    window.location.hash = "#dictionary";
    render(<App store={openStore} />);
    const search3 = await screen.findByLabelText(t("dictionary.search"));
    fireEvent.change(search3, { target: { value: "thameswalk" } });
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();
  });
  it("serves no sample content when only a locked later country has a pack", async () => {
    switzerlandHidden.current = true;
    englandOverride.current = englandFiles("passed");
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    window.location.hash = "#dictionary";
    render(<App store={store} />);
    const search = await screen.findByLabelText(t("dictionary.search"));
    // "remote" is a sample-pack word; the sample must not stand in for a loaded country.
    fireEvent.change(search, { target: { value: "remote" } });
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();
    fireEvent.change(search, { target: { value: "thameswalk" } });
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();
    cleanup();

    // Once Switzerland is unlocked, England's pack is served.
    await store.recordUnlock("switzerland");
    window.location.hash = "#dictionary";
    render(<App store={store} />);
    const search2 = await screen.findByLabelText(t("dictionary.search"));
    fireEvent.change(search2, { target: { value: "thameswalk" } });
    expect(await screen.findByText("thameswalk")).toBeTruthy();
  });

  it("gives Diagnosis opened directly the England exercises once the unlocks load", async () => {
    fakeScreens.current = true;
    englandOverride.current = englandFiles("passed");
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.recordUnlock("switzerland");
    const realList = store.listUnlocks.bind(store);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    store.listUnlocks = async () => {
      await gate;
      return realList();
    };
    window.location.hash = "#diagnosis";
    render(<App store={store} />);
    // Diagnosis waits for the unlocks (and England's pack) instead of starting on Switzerland.
    expect((await screen.findByRole("status")).textContent).toBe(t("app.loading"));
    expect(screen.queryByTestId("diagnosis-items")).toBeNull();
    await act(async () => {
      release();
      await gate;
    });
    await waitFor(() =>
      expect(screen.getByTestId("diagnosis-items").textContent).toContain("en-b01-thameswalk-1"),
    );
  });

  it("opens England when an unlock write finishes after the learner has left Play", async () => {
    fakeScreens.current = true;
    englandOverride.current = englandFiles("passed");
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    const realRecord = store.recordUnlock.bind(store);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    store.recordUnlock = async (countryId) => {
      await gate;
      return realRecord(countryId);
    };

    window.location.hash = "#play/learn%3Aremote";
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: "fake-unlock" }));

    await setHash("#dictionary");
    const search = await screen.findByLabelText(t("dictionary.search"));
    fireEvent.change(search, { target: { value: "thameswalk" } });
    expect(await screen.findByText(t("dictionary.notFound"))).toBeTruthy();

    await act(async () => {
      release();
      await gate;
    });
    expect(await screen.findByText("thameswalk")).toBeTruthy();
  });

  it("shows England open in the Journal when an unlock write finishes there", async () => {
    fakeScreens.current = true;
    englandOverride.current = englandFiles("passed");
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    const realRecord = store.recordUnlock.bind(store);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => {
      release = r;
    });
    store.recordUnlock = async (countryId) => {
      await gate;
      return realRecord(countryId);
    };

    window.location.hash = "#play/learn%3Aremote";
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: "fake-unlock" }));

    await setHash("#journal");
    const before = await screen.findByTestId("country-england");
    expect(before.getAttribute("data-state")).toBe("locked");

    await act(async () => {
      release();
      await gate;
    });
    await waitFor(() =>
      expect(screen.getByTestId("country-england").getAttribute("data-state")).toBe("active"),
    );
  });

  it("goes straight from the last task into the assessment, with no completion message", async () => {
    const store = createMemoryStore({ now: () => new Date("2027-01-10T10:00:00Z") });
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    await store.savePlan([
      { id: "learn:remote", kind: "unassigned_new_sense", minutes: 6 },
      { id: "assess", kind: "day_assessment", minutes: 4 },
    ]);
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      const text = document.body.textContent ?? "";
      if (text.includes(t("play.complete")) || text.includes(t("play.set.done"))) seen.push("done message");
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.location.hash = "#play/learn%3Aremote";
    render(<App store={store} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    fireEvent.click(await screen.findByText("far away and hard to reach"));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    fireEvent.click(await screen.findByText(t("games.start")));
    fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: "remote" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    fireEvent.click(await screen.findByText(t("games.confidence.knew")));
    fireEvent.click(await screen.findByText(t("games.continue")));
    // The set goes on with filler questions up to ten; the assessment opens after the last.
    for (let i = 2; i < 10; i++) {
      fireEvent.click(await screen.findByText(t("games.start")));
      fireEvent.click(screen.getAllByRole("listitem").map((li) => li.querySelector("button")).find((b) => b)!);
      fireEvent.click(await screen.findByText(t("games.confidence.knew")));
      fireEvent.click(await screen.findByText(t("games.continue")));
    }
    await screen.findByRole("heading", { name: t("assessment.title") });
    observer.disconnect();
    expect(window.location.hash).toBe("#assessment");
    expect(seen).toEqual([]);
    expect((await store.getCurrentPlan())!.assessedAt).toBeNull();
  });
});
