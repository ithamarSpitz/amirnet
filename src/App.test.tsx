// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.tsx";
import { t } from "./i18n/index.ts";

beforeEach(() => {
  window.location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
    expect(screen.getByRole("navigation").querySelectorAll("a")).toHaveLength(9);
    for (const [hash, key] of [
      ["#dictionary", "dictionary.title"],
      ["#notebook", "notebook.title"],
      ["#journal", "journal.title"],
      ["#diagnosis", "diagnosis.title"],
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
});
