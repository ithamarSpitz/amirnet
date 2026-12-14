// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../i18n/index.ts";
import type { SimBank, SimSection, SimSectionType } from "../sim/bank.ts";
import { CORE_PLAN } from "../sim/engine.ts";
import { createMemorySimStore } from "../sim/memorySimStore.ts";
import type { SimStore } from "../sim/simStore.ts";
import { Simulation } from "./Simulation.tsx";

const QUESTIONS: Record<SimSectionType, number> = {
  sentence_completion: 4,
  reading: 5,
  restatement: 3,
};

function makeSection(type: SimSectionType, level: 1 | 2 | 3, n: number): SimSection {
  const id = `sim-${type}-${level}-${n}`;
  return {
    id,
    type,
    level,
    version: 1,
    passage: type === "reading" ? "Synthetic passage." : null,
    questions: Array.from({ length: QUESTIONS[type] }, (_, i) => ({
      id: `${id}-q${i + 1}`,
      stem: `Synthetic stem ${i + 1}`,
      options: ["alpha", "beta", "gamma", "delta"],
      answer: 0,
    })),
  };
}

function makeBank(): SimBank {
  const sections: SimSection[] = [];
  const explanations: Record<string, string> = {};
  for (const level of [1, 2, 3] as const) {
    for (let n = 1; n <= 4; n++) sections.push(makeSection("sentence_completion", level, n));
    for (let n = 1; n <= 2; n++) sections.push(makeSection("reading", level, n));
    for (let n = 1; n <= 3; n++) sections.push(makeSection("restatement", level, n));
  }
  for (const s of sections)
    for (const q of s.questions) explanations[q.id] = `explanation ${q.id}`;
  return { bankId: "test", version: 1, sections, explanations };
}

const progress = (n: number) => t("simulation.section.progress").replace("{n}", String(n));
const questionBtn = new RegExp(`^${t("simulation.question.label").replace(" {n}", "")} \\d`);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function expectNoCorrectnessText() {
  const text = document.body.textContent ?? "";
  const forbidden = [
    t("simulation.item.right").replace("{option}", "").trim(),
    t("simulation.item.explanation"),
    t("simulation.ratio.branching").replace("{value}", "").trim(),
    t("simulation.ratio.conditional").replace("{value}", "").trim(),
    "explanation sim-",
  ];
  for (const f of forbidden) {
    expect(f.length).toBeGreaterThan(0);
    expect(text).not.toContain(f);
  }
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function click(el: HTMLElement) {
  fireEvent.click(el);
  await settle();
}

function mount(
  props: {
    bank?: SimBank | null;
    finePointer?: boolean;
    store?: SimStore;
  } = {},
) {
  const store = props.store ?? createMemorySimStore();
  const onDone = vi.fn();
  render(
    <Simulation
      store={store}
      bank={props.bank === undefined ? makeBank() : props.bank}
      onDone={onDone}
      finePointer={props.finePointer ?? true}
    />,
  );
  return { store, onDone };
}

async function answerAll(correct: boolean) {
  const n = screen.getAllByRole("button", { name: questionBtn }).length;
  for (let i = 0; i < n; i++) {
    await click(screen.getAllByRole("button", { name: questionBtn })[i] as HTMLElement);
    const radios = screen.getAllByRole("radio");
    await click((correct ? radios[0] : radios[1]) as HTMLElement);
  }
}

describe("Simulation", () => {
  it("shows unavailable message without a bank", async () => {
    mount({ bank: null });
    expect(screen.getByText(t("simulation.unavailable"))).toBeTruthy();
  });

  it("runs a practice section: move-on gating, no correctness text, ltr stems", async () => {
    mount();
    await settle();
    await click(screen.getByRole("button", { name: t("simulation.start") }));
    expect(screen.getByText(progress(1))).toBeTruthy();

    const stem = screen.getByTestId("stem");
    expect(stem.getAttribute("dir")).toBe("ltr");
    expect(stem.getAttribute("lang")).toBe("en");
    expect(screen.getByText("alpha").getAttribute("dir")).toBe("ltr");

    const moveOn = screen.getByRole("button", { name: t("simulation.moveOn") }) as HTMLButtonElement;
    expect(moveOn.disabled).toBe(true);
    await click(screen.getAllByRole("radio")[1] as HTMLElement);
    expect(moveOn.disabled).toBe(true);
    expectNoCorrectnessText();

    await answerAll(true);
    expectNoCorrectnessText();
    expect(
      (screen.getByRole("button", { name: t("simulation.moveOn") }) as HTMLButtonElement).disabled,
    ).toBe(false);
    await click(screen.getByRole("button", { name: t("simulation.moveOn") }));
    expect(screen.getByText(progress(2))).toBeTruthy();
  });

  it("hiding the clock removes time text and expiry still advances", async () => {
    mount();
    await settle();
    await click(screen.getByRole("button", { name: t("simulation.start") }));
    expect(screen.getByLabelText(t("simulation.clock.label"))).toBeTruthy();
    await click(screen.getByRole("button", { name: t("simulation.clock.hide") }));
    expect(screen.queryByLabelText(t("simulation.clock.label"))).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d+:\d\d/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync((CORE_PLAN[0]!.minutes + 1) * 60_000);
    });
    expect(screen.getByText(progress(2))).toBeTruthy();
    // the hidden-clock choice carries into the next section
    expect(screen.queryByLabelText(t("simulation.clock.label"))).toBeNull();
    expect(screen.getByRole("button", { name: t("simulation.clock.show") })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d+:\d\d/);
  });

  it("disables readiness without confirmation or fine pointer", async () => {
    mount({ finePointer: true });
    await settle();
    const ready = screen.getByLabelText(t("simulation.mode.readiness")) as HTMLInputElement;
    expect(ready.disabled).toBe(true);
    expect(screen.getByText(t("simulation.preflight.needConfirm"))).toBeTruthy();
    await click(screen.getByLabelText(t("simulation.preflight.confirm")));
    expect(ready.disabled).toBe(false);
    cleanup();

    mount({ finePointer: false });
    await settle();
    await click(screen.getByLabelText(t("simulation.preflight.confirm")));
    expect(
      (screen.getByLabelText(t("simulation.mode.readiness")) as HTMLInputElement).disabled,
    ).toBe(true);
    expect(screen.getByText(t("simulation.preflight.needDevice"))).toBeTruthy();
  });

  it("exit needs an in-page confirmation", async () => {
    mount();
    await settle();
    await click(screen.getByRole("button", { name: t("simulation.start") }));
    await click(screen.getByRole("button", { name: t("simulation.exit") }));
    await click(screen.getByRole("button", { name: t("simulation.exit.confirm") }));
    expect(screen.getByRole("button", { name: t("simulation.start") })).toBeTruthy();
  });

  it("finished run shows ratios and the Hebrew explanation of a wrong item", async () => {
    const { onDone } = mount();
    await settle();
    await click(screen.getByRole("button", { name: t("simulation.start") }));
    for (let i = 0; i < 6; i++) {
      await answerAll(i !== 0);
      await click(screen.getByRole("button", { name: new RegExp(`^(${t("simulation.moveOn")}|${t("simulation.finishLast")})$`) }));
    }
    expect(screen.getByText(t("simulation.finished.title"))).toBeTruthy();
    expect(screen.getAllByText(/0\/4/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/3\/3|5\/5/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/explanation sim-/).length).toBeGreaterThan(0);
    expect(screen.queryByText(t("simulation.verdict.valid"))).toBeNull();
    await click(screen.getByRole("button", { name: t("simulation.done") }));
    expect(onDone).toHaveBeenCalled();
  });

  it("reconciles an unattended deadline when the window regains focus", async () => {
    let time = 1_800_000_000_000;
    const store = createMemorySimStore({ now: () => new Date(time) });
    mount({ store });
    await settle();
    await click(screen.getByRole("button", { name: t("simulation.start") }));
    expect(screen.getByText(progress(1))).toBeTruthy();
    time += 5 * 60_000;
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(screen.getByText(progress(2))).toBeTruthy();
  });

  it("marks the device before a phone resume can finish an expired final section", async () => {
    let time = 1_800_000_000_000;
    const store = createMemorySimStore({ now: () => new Date(time) });
    const bank = makeBank();
    const started = await store.start({
      mode: "readiness",
      profileId: "test",
      profileVersion: 1,
      bankVersion: bank.version,
      algorithm: "test",
    });
    const used = new Set<string>();
    for (const plan of CORE_PLAN) {
      const section = bank.sections.find(
        (candidate) => candidate.type === plan.type && !used.has(candidate.id),
      )!;
      used.add(section.id);
      await store.openSection({
        sessionId: started.id,
        position: plan.position,
        sectionId: section.id,
        sectionType: section.type,
        level: section.level,
        minutes: plan.minutes,
      });
      if (plan.position < CORE_PLAN.length)
        await store.closeSection(started.id, plan.position);
    }
    time += (CORE_PLAN.at(-1)!.minutes + 1) * 60_000;

    mount({ bank, store, finePointer: false });
    await settle();
    expect(screen.getByText(t("simulation.finished.title"))).toBeTruthy();
    expect(screen.getByText(t("simulation.verdict.invalid"))).toBeTruthy();
    expect((await store.listSessions())[0]!.disqualified).toContain("device");
  });
});
