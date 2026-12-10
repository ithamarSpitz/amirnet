// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSamplePack } from "../content/samplePack";
import type { Exercise, Skill } from "../content/exercise";
import { createMemoryStore } from "../data/memoryStore";
import { t } from "../i18n/index.ts";
import { diagnosisItems, summarizeDiagnosis } from "../learning/diagnosis.ts";
import { Diagnosis } from "./Diagnosis.tsx";

afterEach(cleanup);

const res = (skill: Skill, over: Record<string, unknown> = {}) => ({
  skill,
  outcome: "correct" as const,
  confidence: "knew" as const,
  aided: false,
  ...over,
});

describe("summarizeDiagnosis", () => {
  it("needs five answers to measure a skill", () => {
    const four = summarizeDiagnosis(Array.from({ length: 4 }, () => res("grammar")));
    expect(four.grammar.status).toBe("not_measured");
    const five = summarizeDiagnosis(Array.from({ length: 5 }, () => res("grammar")));
    expect(five.grammar.status).toBe("measured");
    expect(five.grammar.knownIndependently).toBe(5);
    expect(Object.keys(five)).toHaveLength(5);
  });

  it("does not count guessed or aided correct answers as known", () => {
    const s = summarizeDiagnosis([
      res("reading", { confidence: "guessed" }),
      res("reading", { aided: true }),
      res("reading", { outcome: "incorrect" }),
      res("reading"),
    ]);
    expect(s.reading.answered).toBe(4);
    expect(s.reading.knownIndependently).toBe(1);
  });
});

describe("diagnosisItems", () => {
  it("returns the first exercise of each family in input order", () => {
    const mk = (id: string, familyId: string) => ({ id, familyId }) as unknown as Exercise;
    const items = diagnosisItems([mk("a", "f1"), mk("b", "f2"), mk("c", "f1"), mk("d", "f3")]);
    expect(items.map((e) => e.id)).toEqual(["a", "b", "d"]);
  });
});

describe("Diagnosis", () => {
  async function answerOne(store: ReturnType<typeof createMemoryStore>, pack: ReturnType<typeof loadSamplePack>) {
    render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    fireEvent.click(screen.getByText(t("games.start")));
    const first = diagnosisItems(pack.exercises)[0];
    expect(first?.kind).toBe("choice");
    if (first?.kind === "choice") fireEvent.click(screen.getByText(first.options[0] ?? ""));
    fireEvent.click(screen.getByText(t("games.confidence.knew")));
    await screen.findByText(t("games.continue"));
  }

  it("records one practice attempt and no evidence events", async () => {
    const store = createMemoryStore({ now: () => new Date("2026-12-10T10:00:00Z") });
    const alloc = vi.spyOn(store, "allocateOpportunity");
    const submit = vi.spyOn(store, "submitAttempt");
    await answerOne(store, loadSamplePack());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(alloc).toHaveBeenCalledTimes(1);
    expect(alloc.mock.calls[0]?.[0].phase).toBe("practice");
    expect(await store.listEvidenceEvents()).toHaveLength(0);
  });

  it("shows every skill as not yet measured after stopping early", async () => {
    const store = createMemoryStore({ now: () => new Date("2026-12-10T10:00:00Z") });
    const pack = loadSamplePack();
    const submit = vi.spyOn(store, "submitAttempt");
    await answerOne(store, pack);
    fireEvent.click(screen.getByText(t("games.continue")));
    const second = diagnosisItems(pack.exercises)[1];
    expect(second?.kind).toBe("choice");
    fireEvent.click(screen.getByText(t("games.start")));
    if (second?.kind === "choice") fireEvent.click(screen.getByText(second.options[0] ?? ""));
    fireEvent.click(screen.getByText(t("games.confidence.knew")));
    await screen.findByText(t("games.continue"));
    expect(submit).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText(t("games.exit")));
    expect(screen.getAllByText(new RegExp(t("diagnosis.not_measured")))).toHaveLength(5);
    expect(document.body.textContent ?? "").not.toMatch(/\d\s*%/);
  });
});
