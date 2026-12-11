// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/index.ts";
import { CORE_PLAN } from "../sim/engine.ts";
import { createMemorySimStore } from "../sim/memorySimStore.ts";
import type { SimMode, SimStore } from "../sim/simStore.ts";
import { Readiness } from "./Readiness.tsx";

afterEach(cleanup);

const TYPES = ["sentence_completion", "reading", "restatement"];
let clockMs = Date.parse("2027-01-10T10:00:00Z");
const MIN = 60_000;

function makeStore(): SimStore {
  return createMemorySimStore({ now: () => new Date(clockMs) });
}

let sectionN = 0;
async function run(store: SimStore, mode: SimMode, finish: boolean) {
  const { id } = await store.start({
    mode,
    profileId: "p",
    profileVersion: 1,
    bankVersion: 1,
    algorithm: "branch-e1",
  });
  for (const p of CORE_PLAN) {
    await store.openSection({
      sessionId: id,
      position: p.position,
      sectionId: `sec-${++sectionN}`,
      sectionType: TYPES[(p.position - 1) % 3] as string,
      level: 2,
      minutes: 5,
    });
    await store.saveAnswer({
      sessionId: id,
      position: p.position,
      questionId: `q-${sectionN}`,
      choice: 1,
      outcome: "correct",
      flagged: false,
    });
    await store.closeSection(id, p.position);
    clockMs += MIN;
  }
  if (finish) await store.finish(id, false);
  return id;
}

function text() {
  return document.body.textContent ?? "";
}

describe("Readiness", () => {
  it("shows not enough data and not measured with no sessions", async () => {
    render(<Readiness store={makeStore()} bank={null} />);
    expect(screen.getByRole("status").textContent).toBe(t("readiness.loading"));
    await screen.findByText(t("readiness.notEnough"));
    expect(screen.getAllByText(t("readiness.notMeasured")).length).toBe(6);
    expect(screen.getByTestId("valid-count").textContent).toContain("0");
  });

  it("counts one valid readiness run", async () => {
    const store = makeStore();
    await run(store, "readiness", true);
    render(<Readiness store={store} bank={null} />);
    await screen.findByText(t("readiness.notEnough"));
    expect(screen.getByTestId("valid-count").textContent).toBe(
      t("readiness.valid.count").replace("{n}", "1").replace("{min}", "3"),
    );
    const first = screen.getByTestId("type-sentence_completion");
    const alloc = CORE_PLAN.filter((p) => (p.position - 1) % 3 === 0).reduce(
      (n, p) => n + p.questions,
      0,
    );
    expect(first.textContent).toContain(`2/${alloc}`);
    expect(first.textContent).toContain("2/2");
    expect(within(first).getByTestId("level-sentence_completion-2")).toBeTruthy();
    expect(screen.getByText(t("readiness.other.empty"))).toBeTruthy();
  });

  it("lists a practice run only among other simulations", async () => {
    const store = makeStore();
    const id = await run(store, "practice", true);
    render(<Readiness store={store} bank={null} />);
    await screen.findByText(t("readiness.notEnough"));
    expect(screen.getByTestId("valid-count").textContent).toContain("0");
    const row = screen.getByTestId(`other-${id}`);
    expect(row.textContent).toContain(t("readiness.reason.practice_mode"));
    expect(screen.getAllByText(t("readiness.notMeasured")).length).toBe(6);
    expect(text()).not.toContain("%");
    expect(text()).not.toMatch(/score/i);
  });

  it("lists an active session as not finished", async () => {
    const store = makeStore();
    await store.start({
      mode: "readiness",
      profileId: "p",
      profileVersion: 1,
      bankVersion: 1,
      algorithm: "branch-e1",
    });
    render(<Readiness store={store} bank={null} />);
    await screen.findByText(t("readiness.reason.not_finished"), { exact: false });
  });

  it("shows an alert on failure and retries", async () => {
    const store = makeStore();
    const list = vi
      .spyOn(store, "listSessions")
      .mockRejectedValueOnce(new Error("down"));
    render(<Readiness store={store} bank={null} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(t("readiness.error"));
    fireEvent.click(screen.getByRole("button", { name: t("readiness.retry") }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(list).toHaveBeenCalledTimes(2);
    await screen.findByText(t("readiness.notEnough"));
  });
});
