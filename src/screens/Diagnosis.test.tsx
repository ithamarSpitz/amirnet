// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSamplePack } from "../content/samplePack";
import type { Exercise, Skill } from "../content/exercise";
import { createMemoryStore } from "../data/memoryStore";
import { StoreError, type LearningStore } from "../data/learningStore";
import { clearAssessmentSessions, PAGE_ID, updateSession, type AssessmentSession } from "../learning/assessmentSession.ts";
import { t } from "../i18n/index.ts";
import { diagnosisItems, summarizeDiagnosis } from "../learning/diagnosis.ts";
import { Diagnosis } from "./Diagnosis.tsx";

beforeEach(() => {
  localStorage.clear();
  clearAssessmentSessions();
});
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
    fireEvent.click(await screen.findByText(t("games.start")));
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

  const NOW = () => new Date("2026-12-10T10:00:00Z");

  async function answerCurrent(pack: ReturnType<typeof loadSamplePack>, i: number, wait = true) {
    const ex = diagnosisItems(pack.exercises)[i];
    expect(ex?.kind).toBe("choice");
    fireEvent.click(await screen.findByText(t("games.start")));
    if (ex?.kind === "choice") fireEvent.click(screen.getByText(ex.options[0] ?? ""));
    fireEvent.click(screen.getByText(t("games.confidence.knew")));
    if (wait) await screen.findByText(t("games.continue"));
  }

  it("resumes at the third question after unmount and remount, and reports all answers", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const first = render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 0);
    fireEvent.click(screen.getByText(t("games.continue")));
    await answerCurrent(pack, 1);
    fireEvent.click(screen.getByText(t("games.continue")));
    first.unmount();
    render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    const third = diagnosisItems(pack.exercises)[2];
    if (third?.kind === "choice") expect(screen.getByText(t(`games.instructions.${third.template}`))).toBeTruthy();
    fireEvent.click(screen.getByText(t("games.exit")));
    const answered = screen.getAllByText(new RegExp(`${t("diagnosis.answered")} \\d`));
    const total = answered.reduce((n, el) => n + Number(/(\d+)/.exec(el.textContent ?? "")?.[1] ?? 0), 0);
    expect(total).toBe(2);
  });

  it("keeps the order after a fresh tree with the same localStorage", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const a = render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 0);
    fireEvent.click(screen.getByText(t("games.continue")));
    a.unmount();
    const keys = Object.keys(localStorage).filter((k) => k.includes("assessment"));
    expect(keys).toHaveLength(1);
    const stored = JSON.parse(localStorage.getItem(keys[0] ?? "") ?? "{}") as { order: string[] };
    expect(stored.order).toEqual(diagnosisItems(pack.exercises).map((e) => e.id));
    const submit = vi.spyOn(store, "submitAttempt");
    render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 1);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  function wrap(store: LearningStore, fail: (n: number) => Error | null) {
    const calls: { opportunityId: string; operationId: string }[] = [];
    const wrapped: LearningStore = {
      ...store,
      serverNow: () => store.serverNow(),
      allocateOpportunity: (o) => store.allocateOpportunity(o),
      submitAttempt: async (a) => {
        calls.push({ opportunityId: a.opportunityId, operationId: a.operationId });
        const err = fail(calls.length);
        if (err) throw err;
        return store.submitAttempt(a);
      },
    };
    return { wrapped, calls };
  }

  it("retries a failed save with the same operation and opportunity", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const { wrapped, calls } = wrap(store, (n) => (n === 1 ? new StoreError("offline") : null));
    render(<Diagnosis store={wrapped} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 0, false);
    await screen.findByText(t("games.error"));
    fireEvent.click(screen.getByText(t("games.retry")));
    await screen.findByText(t("games.continue"));
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual(calls[0]);
    await expect(
      store.submitAttempt({
        opportunityId: calls[0]?.opportunityId ?? "",
        operationId: crypto.randomUUID(),
        outcome: "correct",
        confidence: null,
        aided: false,
      }),
    ).rejects.toMatchObject({ code: "already_answered" });
  });

  it("treats already_answered as saved for a question this session saved", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const items = diagnosisItems(pack.exercises);
    const first = items[0] as Exercise;
    const stub = wrap(store, () => new StoreError("already_answered"));
    render(<Diagnosis store={stub.wrapped} pack={pack} onDone={() => {}} />);
    fireEvent.click(await screen.findByText(t("games.start")));
    if (first.kind === "choice") fireEvent.click(screen.getByText(first.options[0] ?? ""));
    // Another mount of the same session records this question as saved before our save returns.
    const key = Object.keys(localStorage).find((k) => k.includes("assessment")) ?? "";
    updateSession(key, (cur) => ({
      ...(cur as AssessmentSession),
      results: { ...(cur as AssessmentSession).results, [first.id]: res(first.skill) },
    }));
    fireEvent.click(screen.getByText(t("games.confidence.knew")));
    await screen.findByText(t("games.continue"));
    await waitFor(() => expect(stub.calls).toHaveLength(1));
    expect(screen.queryByText(t("games.error"))).toBeNull();
    const s = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(Object.keys(s.results)).toEqual([first.id]);
    expect(s.elsewhere).toEqual([]);
    expect(s.pending).toEqual({});
    fireEvent.click(screen.getByText(t("games.exit")));
    const answered = screen.getAllByText(new RegExp(`${t("diagnosis.answered")} \\d`));
    const total = answered.reduce((n, el) => n + Number(/(\d+)/.exec(el.textContent ?? "")?.[1] ?? 0), 0);
    expect(total).toBe(1);
  });

  it("skips and leaves out a question answered elsewhere", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const items = diagnosisItems(pack.exercises);
    const ex = items[0] as Exercise;
    const { recordAnswer } = await import("../learning/attempt.ts");
    await recordAnswer(store, {
      taskId: "diagnosis",
      attemptOrdinal: 1,
      exercise: ex,
      phase: "practice",
      response: { kind: "choice", index: 0 },
      confidence: "knew",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    render(<Diagnosis store={store} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 0, false);
    await screen.findByText(t("diagnosis.elsewhere"));
    expect(screen.queryByText(t("games.error"))).toBeNull();
    const key = Object.keys(localStorage).find((k) => k.includes("assessment")) ?? "";
    const s = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(s.elsewhere).toEqual([ex.id]);
    expect(s.results).toEqual({});
    fireEvent.click(await screen.findByText(t("games.exit")));
    expect(screen.getAllByText(new RegExp(t("diagnosis.not_measured")))).toHaveLength(5);
  });

  it("keeps order and answers when the pack grows after a remount", async () => {
    const store = createMemoryStore({ now: NOW });
    const full = loadSamplePack();
    const items = diagnosisItems(full.exercises);
    expect(items.length).toBeGreaterThan(3);
    const small = { ...full, exercises: full.exercises.filter((e) => items.slice(0, 2).some((i) => i.familyId === e.familyId)) };
    const a = render(<Diagnosis store={store} pack={small} onDone={() => {}} />);
    await answerCurrent(small, 0);
    fireEvent.click(screen.getByText(t("games.continue")));
    a.unmount();
    render(<Diagnosis store={store} pack={full} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    const key = Object.keys(localStorage).find((k) => k.includes("assessment")) ?? "";
    const s = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(s.order).toEqual(items.map((e) => e.id));
    expect(Object.keys(s.results)).toEqual([items[0]?.id]);
  });

  it("keeps the stored order and does not finish when a smaller pack mounts first", async () => {
    const store = createMemoryStore({ now: NOW });
    const full = loadSamplePack();
    const items = diagnosisItems(full.exercises);
    expect(items.length).toBeGreaterThan(3);
    const small = { ...full, exercises: full.exercises.filter((e) => items.slice(0, 2).some((i) => i.familyId === e.familyId)) };
    // The session is saved with the combined pack: every item of the small pack is answered.
    const a = render(<Diagnosis store={store} pack={full} onDone={() => {}} />);
    await answerCurrent(full, 0);
    fireEvent.click(screen.getByText(t("games.continue")));
    await answerCurrent(full, 1);
    fireEvent.click(screen.getByText(t("games.continue")));
    a.unmount();
    const key = Object.keys(localStorage).find((k) => k.includes("assessment")) ?? "";
    // A refresh first mounts with the small pack (unlocks still loading).
    const b = render(<Diagnosis store={store} pack={small} onDone={() => {}} />);
    await screen.findByText(t("diagnosis.report.title"));
    b.unmount();
    const s = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(s.order).toEqual(items.map((e) => e.id));
    expect(s.finished).toBe(false);
    // The combined pack arrives: the third question is asked, and the answers are kept.
    const submit = vi.spyOn(store, "submitAttempt");
    render(<Diagnosis store={store} pack={full} onDone={() => {}} />);
    await answerCurrent(full, 2);
    expect(submit).toHaveBeenCalledTimes(1);
    const after = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(after.order).toEqual(items.map((e) => e.id));
    expect(Object.keys(after.results).sort()).toEqual(items.slice(0, 3).map((e) => e.id).sort());
  });

  it("resumes a demo session of this page load and discards one from an earlier page load", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const items = diagnosisItems(pack.exercises);
    const a = render(<Diagnosis store={store} pack={pack} scope="demo" onDone={() => {}} />);
    await answerCurrent(pack, 0);
    fireEvent.click(screen.getByText(t("games.continue")));
    a.unmount();
    const key = Object.keys(localStorage).find((k) => k.includes("assessment.demo.")) ?? "";
    expect(JSON.parse(localStorage.getItem(key) ?? "{}").page).toBe(PAGE_ID);
    // Same page load: the demo session resumes at the second question.
    const b = render(<Diagnosis store={store} pack={pack} scope="demo" onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    expect(JSON.parse(localStorage.getItem(key) ?? "{}").index).toBe(1);
    b.unmount();
    // A session from an earlier page load: its memory store is gone, so start fresh.
    updateSession(key, (cur) => ({ ...(cur as AssessmentSession), page: "earlier-page-load" }));
    render(<Diagnosis store={createMemoryStore({ now: NOW })} pack={pack} scope="demo" onDone={() => {}} />);
    await screen.findByText(t("games.start"));
    const s = JSON.parse(localStorage.getItem(key) ?? "{}");
    expect(s.page).toBe(PAGE_ID);
    expect(s.index).toBe(0);
    expect(s.results).toEqual({});
    expect(s.operationIds).toEqual({});
    expect(s.order).toEqual(items.map((e) => e.id));
  });

  it("resubmits a pending answer on resume instead of asking again", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    const failing = wrap(store, () => new StoreError("offline"));
    const a = render(<Diagnosis store={failing.wrapped} pack={pack} onDone={() => {}} />);
    await answerCurrent(pack, 0, false);
    await screen.findByText(t("games.error"));
    a.unmount();
    const ok = wrap(store, () => null);
    render(<Diagnosis store={ok.wrapped} pack={pack} onDone={() => {}} />);
    await screen.findByText(t("games.continue"));
    expect(screen.queryByText(t("games.start"))).toBeNull();
    expect(ok.calls).toHaveLength(1);
    expect(ok.calls[0]?.operationId).toBe(failing.calls[0]?.operationId);
  });

  it("does not persist a finished session when the first pack has no diagnostic items", async () => {
    const store = createMemoryStore({ now: NOW });
    const full = loadSamplePack();
    const empty = { ...full, exercises: [] };
    const a = render(<Diagnosis store={store} pack={empty} onDone={() => {}} />);
    await screen.findByText(t("diagnosis.report.title"));
    a.unmount();
    const key = Object.keys(localStorage).find((k) => k.includes("assessment")) ?? "";
    expect(JSON.parse(localStorage.getItem(key) ?? "{}").finished).toBe(false);
    render(<Diagnosis store={store} pack={full} onDone={() => {}} />);
    await screen.findByText(t("games.start"));
  });

  it("ignores a second click while a save is in flight", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { wrapped } = wrap(store, () => null);
    const calls: string[] = [];
    const slow: LearningStore = {
      ...wrapped,
      submitAttempt: async (a) => {
        calls.push(a.operationId);
        await gate;
        return wrapped.submitAttempt(a);
      },
    };
    render(<Diagnosis store={slow} pack={pack} onDone={() => {}} />);
    const first = diagnosisItems(pack.exercises)[0];
    fireEvent.click(await screen.findByText(t("games.start")));
    if (first?.kind === "choice") fireEvent.click(screen.getByText(first.options[0] ?? ""));
    const knew = screen.getByText(t("games.confidence.knew"));
    // Two clicks in the same tick, before React re-renders: only one save may start.
    act(() => {
      knew.click();
      knew.click();
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByText(t("games.confidence.knew"))).toBeNull();
    release();
    await screen.findByText(t("games.continue"));
    expect(calls).toHaveLength(1);
  });
  it("does not write the session back when sign-out clears it during a save", async () => {
    const store = createMemoryStore({ now: NOW });
    const pack = loadSamplePack();
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const { wrapped } = wrap(store, () => null);
    const slow: LearningStore = {
      ...wrapped,
      submitAttempt: async (a) => {
        await gate;
        return wrapped.submitAttempt(a);
      },
    };
    const view = render(<Diagnosis store={slow} pack={pack} onDone={() => {}} />);
    const first = diagnosisItems(pack.exercises)[0];
    fireEvent.click(await screen.findByText(t("games.start")));
    if (first?.kind === "choice") fireEvent.click(screen.getByText(first.options[0] ?? ""));
    fireEvent.click(screen.getByText(t("games.confidence.knew")));
    await waitFor(() => expect(screen.queryByText(t("games.confidence.knew"))).toBeNull());
    // Sign-out: sessions are cleared and the screen unmounts while the save is in flight.
    clearAssessmentSessions();
    view.unmount();
    release();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await new Promise((r) => setTimeout(r, 20));
    const keys = Object.keys(localStorage).filter((k) => k.startsWith("amirnet.assessment."));
    expect(keys).toEqual([]);
  });
});
