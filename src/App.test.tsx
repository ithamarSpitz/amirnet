// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import App from "./App.tsx";
import { t } from "./i18n/index.ts";

beforeEach(() => {
  window.location.hash = "";
});
afterEach(cleanup);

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
    expect(screen.getByRole("navigation").querySelectorAll("a")).toHaveLength(6);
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
});
