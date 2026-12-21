// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import App from "./App.tsx";
import type { AuthPort } from "./auth/auth.ts";
import type { SignUpPort } from "./auth/signUp.ts";
import { t } from "./i18n/index.ts";

let errorSpy: MockInstance<(...args: unknown[]) => void>;
// Every text that ever showed a missing-translation marker, on any screen of the flow.
let missingSeen: string[] = [];
let observer: MutationObserver | null = null;

function recordMissing() {
  const text = document.body.textContent ?? "";
  if (text.includes("[[")) missingSeen.push(text.slice(text.indexOf("[["), text.indexOf("[[") + 60));
}

beforeEach(() => {
  window.location.hash = "";
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  missingSeen = [];
  observer = new MutationObserver(recordMissing);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
});

afterEach(() => {
  observer?.disconnect();
  observer = null;
  cleanup();
  vi.restoreAllMocks();
});

function unexpectedErrors() {
  return errorSpy.mock.calls.filter(
    (args) => !args.some((a) => typeof a === "string" && a.includes("not wrapped in act")),
  );
}

function expectClean() {
  expect(unexpectedErrors()).toEqual([]);
  recordMissing();
  expect(missingSeen).toEqual([]);
}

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

async function answerFatigue() {
  fireEvent.click(await screen.findByRole("button", { name: t("today.fatigue.normal") }));
  await screen.findByText(t("today.plan.explain"));
}

function firstEnabled(root: HTMLElement) {
  const b = within(root)
    .getAllByRole("button")
    .find((x) => !(x as HTMLButtonElement).disabled);
  if (!b) throw new Error("no enabled button");
  return b;
}

async function answerOneExercise() {
  fireEvent.click(await screen.findByRole("button", { name: t("games.start") }));
  const typed = screen.queryByLabelText(t("games.typed.label"));
  const wordsSection = screen.queryByRole("region", { name: t("games.match.words") });
  if (wordsSection) {
    const pairCount = within(wordsSection).getAllByRole("button").length;
    for (let i = 0; i < pairCount; i++) {
      fireEvent.click(firstEnabled(screen.getByRole("region", { name: t("games.match.words") })));
      fireEvent.click(firstEnabled(screen.getByRole("region", { name: t("games.match.glosses") })));
    }
  } else if (typed) {
    fireEvent.change(typed, { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: t("games.typed.submit") }));
  } else {
    const items = await screen.findAllByRole("listitem");
    fireEvent.click(within(items[0] as HTMLElement).getByRole("button"));
  }
  fireEvent.click(await screen.findByRole("button", { name: t("games.confidence.knew") }));
  fireEvent.click(await screen.findByRole("button", { name: t("games.continue") }));
}

describe("smoke: whole app", () => {
  it("flow A: demo mode from Setup through Play to every other screen", async () => {
    render(<App />);
    await finishSetup();
    await answerFatigue();

    const items = screen.getAllByRole("listitem");
    expect(items.length).toBeGreaterThan(0);
    expect(screen.queryByText(t("today.empty"))).toBeNull();

    fireEvent.click(screen.getByRole("link", { name: t("today.start") }));
    await setHash(window.location.hash);

    // Answer every exercise until the task completes.
    for (let i = 0; i < 50; i++) {
      const done = screen.queryByText(t("play.complete"));
      if (done) break;
      await screen.findByRole("button", { name: t("games.start") });
      await answerOneExercise();
      await waitFor(() =>
        expect(
          screen.queryByText(t("play.complete")) ?? screen.queryByRole("button", { name: t("games.start") }),
        ).not.toBeNull(),
      );
    }
    await screen.findByText(t("play.complete"));

    fireEvent.click(screen.getByRole("button", { name: t("play.backToday") }));
    await setHash(window.location.hash);
    await waitFor(() => expect(screen.queryByText(t("play.complete"))).toBeNull());

    expect(screen.queryByText(t("today.fatigue.question"))).toBeNull();
    await screen.findByText(t("today.plan.explain"));
    expect(screen.getAllByText(new RegExp(t("today.done"))).length).toBeGreaterThan(0);

    const screens = [
      ["#dictionary", "dictionary.title", () => screen.getByLabelText(t("dictionary.search"))],
      // The notebook lists rules, or says it has none (the reviewed country pack has none yet).
      [
        "#notebook",
        "notebook.title",
        () =>
          screen.queryAllByText(new RegExp(t("notebook.words"))).length > 0 ||
          screen.queryByText(t("notebook.grammar.title")) !== null ||
          screen.queryByText(t("notebook.empty")) !== null,
      ],
      ["#journal", "journal.title", () => screen.getAllByRole("listitem")],
      ["#diagnosis", "diagnosis.title", () => screen.getByRole("button", { name: t("games.start") })],
    ] as const;
    for (const [hash, key, stateElement] of screens) {
      await setHash(hash);
      await screen.findByRole("heading", { level: 1, name: t(key) });
      await waitFor(() => expect(stateElement()).toBeTruthy());
      expect(screen.queryByText(t("app.error"))).toBeNull();
      expect(screen.queryByText(t("app.offline"))).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    }
    expectClean();
  });

  it("flow B: signed out, sign up with a session, land on Setup", async () => {
    const port: AuthPort = {
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    const signUp: SignUpPort = {
      signUp: async () => ({ data: { session: {} }, error: null }),
    };
    render(<App auth={{ port, initialSignedIn: false, redirectTo: "http://localhost/", signUp }} />);

    const link = screen.getByRole("link", { name: t("nav.signUp") });
    fireEvent.click(link);
    await setHash(window.location.hash);

    await screen.findByRole("heading", { name: t("signup.title") });
    fireEvent.change(screen.getByLabelText(t("signup.email")), {
      target: { value: "new@example.com" },
    });
    fireEvent.change(screen.getByLabelText(t("signup.password")), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText(t("signup.repeat")), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: t("signup.submit") }));

    await screen.findByText(t("setup.title"));
    expectClean();
  });
});
