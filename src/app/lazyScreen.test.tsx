// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Component, Suspense, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/index.ts";
import { lazyScreen } from "./lazyScreen.tsx";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

class Outer extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    return this.state.error === null ? this.props.children : <p>outer: {this.state.error}</p>;
  }
}

describe("lazyScreen", () => {
  it("shows an error with a retry when the chunk fails to load, and the retry loads it again", async () => {
    let calls = 0;
    const Screen = lazyScreen(async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return () => <p>loaded</p>;
    });
    render(
      <Suspense fallback={<p>{t("app.loading")}</p>}>
        <Screen />
      </Suspense>,
    );
    expect((await screen.findByRole("alert")).textContent).toContain(t("app.error"));
    fireEvent.click(screen.getByRole("button", { name: t("app.retry") }));
    expect(await screen.findByText("loaded")).toBeTruthy();
    expect(calls).toBe(2);
  });

  it("passes a render error of the screen on, instead of offering a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Screen = lazyScreen(async () => {
      return function Broken(): ReactNode {
        throw new Error("screen bug");
      };
    });
    render(
      <Outer>
        <Suspense fallback={<p>{t("app.loading")}</p>}>
          <Screen />
        </Suspense>
      </Outer>,
    );
    expect(await screen.findByText("outer: screen bug")).toBeTruthy();
    expect(screen.queryByRole("button", { name: t("app.retry") })).toBeNull();
  });
});
