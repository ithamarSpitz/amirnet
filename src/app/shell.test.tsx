// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/index.ts";
import { Shell, type ShellItem } from "./Shell.tsx";

afterEach(cleanup);

const NAMES = [
  "today",
  "progress",
  "journal",
  "dictionary",
  "notebook",
  "diagnosis",
  "writing",
  "simulation",
  "readiness",
  "settings",
];
const items: ShellItem[] = NAMES.map((n) => ({ name: n, key: `nav.${n}`, href: `#${n}` }));

function setup(onSignOut?: () => void) {
  return render(
    <Shell items={items} current="journal" countryId="italy" onSignOut={onSignOut}>
      <p>content</p>
    </Shell>,
  );
}

describe("Shell", () => {
  it("renders every destination once in the sidebar with the active one marked", () => {
    setup();
    const side = screen.getByRole("navigation", { name: t("app.nav") });
    const links = within(side).getAllByRole("link");
    expect(links).toHaveLength(10);
    const current = links.filter((l) => l.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toContain(t("nav.journal"));
  });

  it("has one brand heading and the country tag", () => {
    setup();
    expect(screen.getAllByRole("heading", { level: 1, name: t("app.title") })).toHaveLength(1);
    expect(screen.getByText(t("journal.country.italy"))).toBeTruthy();
  });

  it("shows the five bottom destinations and opens More with the rest and sign-out", () => {
    const out = vi.fn();
    setup(out);
    const bottom = screen.getByRole("navigation", { name: t("nav.bottom") });
    expect(within(bottom).getAllByRole("link")).toHaveLength(4);
    const more = within(bottom).getByRole("button", { name: t("nav.more") });
    expect(screen.getAllByRole("button", { name: t("auth.signOut") })).toHaveLength(1);
    expect(screen.queryAllByRole("link", { name: t("nav.writing") })).toHaveLength(1);
    fireEvent.click(more);
    for (const n of ["notebook", "diagnosis", "writing", "simulation", "readiness", "settings"]) {
      expect(screen.getAllByRole("link", { name: t(`nav.${n}`) })).toHaveLength(2);
    }
    const buttons = screen.getAllByRole("button", { name: t("auth.signOut") });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]!);
    expect(out).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getAllByRole("button", { name: t("auth.signOut") })).toHaveLength(1);
  });

  it("links the skip link to the main content", () => {
    const { container } = setup();
    const skip = screen.getByRole("link", { name: t("nav.skip") });
    expect(skip.getAttribute("href")).toBe("#main-content");
    const main = container.querySelector("main");
    expect(main?.id).toBe("main-content");
    expect(main?.getAttribute("dir")).toBe("rtl");
  });

  it("moves focus to main without changing the route when the skip link is used", () => {
    window.location.hash = "#journal";
    const { container } = setup();
    fireEvent.click(screen.getByRole("link", { name: t("nav.skip") }));
    expect(window.location.hash).toBe("#journal");
    expect(document.activeElement).toBe(container.querySelector("main"));
  });

  it("omits sign-out without auth", () => {
    setup();
    expect(screen.queryByRole("button", { name: t("auth.signOut") })).toBeNull();
  });
});
