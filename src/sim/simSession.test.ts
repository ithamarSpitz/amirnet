import { describe, expect, it, vi } from "vitest";
import { StoreError } from "../data/learningStore";
import type { SimBank, SimSection, SimSectionType } from "./bank";
import { createMemorySimState, createMemorySimStore } from "./memorySimStore";
import { createSimSession, type SimSession } from "./simSession";
import type { SimStore } from "./simStore";

const T0 = 1_800_000_000_000;
const QUESTIONS: Record<SimSectionType, number> = {
  sentence_completion: 4,
  reading: 5,
  restatement: 3,
};

function makeSection(
  type: SimSectionType,
  level: 1 | 2 | 3,
  n: number,
): SimSection {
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
      options: ["a", "b", "c", "d"],
      answer: i % 4,
    })),
  };
}

function makeBank(): SimBank {
  const sections: SimSection[] = [];
  for (const level of [1, 2, 3] as const) {
    for (let n = 1; n <= 4; n++)
      sections.push(makeSection("sentence_completion", level, n));
    for (let n = 1; n <= 2; n++)
      sections.push(makeSection("reading", level, n));
    for (let n = 1; n <= 3; n++)
      sections.push(makeSection("restatement", level, n));
  }
  return { bankId: "test", version: 1, sections, explanations: {} };
}

function setup(
  opts: {
    mode?: "practice" | "readiness";
    state?: ReturnType<typeof createMemorySimState>;
    storeWrap?: (s: SimStore) => SimStore;
  } = {},
) {
  const clock = { t: T0 };
  const now = () => new Date(clock.t);
  const memState = opts.state ?? createMemorySimState();
  const base = createMemorySimStore({ now, state: memState });
  const store = opts.storeWrap ? opts.storeWrap(base) : base;
  const timers: {
    at: number;
    fn: () => void | Promise<void>;
    live: boolean;
  }[] = [];
  const schedule = (fn: () => void | Promise<void>, ms: number) => {
    const t = { at: clock.t + ms, fn, live: true };
    timers.push(t);
    return () => {
      t.live = false;
    };
  };
  let isOnline = true;
  const listeners = new Set<() => void>();
  const online = {
    isOnline: () => isOnline,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const flush = () => new Promise<void>((r) => setTimeout(r, 0));
  async function advance(ms: number) {
    const end = clock.t + ms;
    for (;;) {
      const due = timers
        .filter((t) => t.live && t.at <= end)
        .sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      due.live = false;
      clock.t = Math.max(clock.t, due.at);
      await due.fn();
      await flush();
    }
    clock.t = end;
    await flush();
  }
  const bank = makeBank();
  const make = (deviceNow: () => Date = now, finePointer?: boolean) =>
    createSimSession({
      store,
      bank,
      mode: opts.mode,
      now: deviceNow,
      schedule,
      online,
      finePointer,
    });
  return {
    clock,
    store,
    memState,
    bank,
    make,
    advance,
    flush,
    setOnline(v: boolean) {
      isOnline = v;
      listeners.forEach((f) => f());
    },
  };
}

async function answerSection(s: SimSession, correct: boolean) {
  const sec = s.getState().section!;
  for (const q of sec.questions) {
    await s.answer(q.id, correct ? q.answer : (q.answer + 1) % 4);
  }
  await s.moveOn();
}

describe("simSession", () => {
  it("runs a full practice simulation to a report of 23 questions", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    expect(s.getState().phase).toBe("preflight");
    await s.begin();
    expect(s.getState().phase).toBe("in_section");
    expect(s.getState().position).toBe(1);
    for (let i = 0; i < 6; i++) {
      expect(s.getState().position).toBe(i + 1);
      await answerSection(s, true);
    }
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.report!.sections).toHaveLength(6);
    expect(st.report!.sections.reduce((n, x) => n + x.allocated, 0)).toBe(23);
    expect(st.report!.readinessValid).toBe(false);
    expect(await e.store.getActive()).toBeNull();
    s.close();
  });

  it("scales section time and report totals to the questions served", async () => {
    const e = setup();
    const shortened = e.bank.sections.find(
      (section) =>
        section.type === "sentence_completion" &&
        section.level === 2 &&
        section.id.endsWith("-1"),
    )!;
    shortened.questions = shortened.questions.slice(0, 3);
    const s = e.make();
    await s.ready();
    await s.begin();
    expect(s.getState().section?.id).toBe(shortened.id);
    expect(s.getState().section?.questions).toHaveLength(3);
    expect(s.getState().remainingMs).toBe(3 * 60_000);
    expect((await e.store.getActive())!.sections[0]!.minutes).toBe(3);
    for (let i = 0; i < 6; i++) await answerSection(s, true);
    const report = s.getState().report!;
    expect(report.sections[0]!.allocated).toBe(3);
    expect(report.sections.reduce((n, section) => n + section.allocated, 0)).toBe(
      22,
    );
    s.close();
  });

  it("moveOn does nothing until every question is answered", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    await s.begin();
    const q = s.getState().section!.questions[0]!;
    await s.answer(q.id, q.answer);
    await s.moveOn();
    expect(s.getState().position).toBe(1);
    s.close();
  });

  it("moves the second section to level 3 after all correct and to 1 after all wrong", async () => {
    for (const [correct, level] of [
      [true, 3],
      [false, 1],
    ] as const) {
      const e = setup();
      const s = e.make();
      await s.ready();
      await s.begin();
      expect(s.getState().section!.level).toBe(2);
      await answerSection(s, correct);
      expect(s.getState().section!.level).toBe(level);
      s.close();
    }
  });

  it("expires a section at the deadline, counts unanswered, and opens the next", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    await s.begin();
    const q = s.getState().section!.questions[0]!;
    await s.answer(q.id, q.answer);
    await e.advance(4 * 60_000 + 1000);
    expect(s.getState().position).toBe(2);
    const active = await e.store.getActive();
    expect(active!.sections[0]!.closeReason).toBe("expired");
    for (let i = 1; i < 6; i++) await answerSection(s, true);
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.report!.sections[0]!.unanswered).toBe(3);
    expect(st.report!.sections[0]!.allocated).toBe(4);
    s.close();
  });

  it("resumes with the same deadline and saved answers", async () => {
    const e = setup();
    const a = e.make();
    await a.ready();
    await a.begin();
    const q = a.getState().section!.questions[0]!;
    await a.answer(q.id, 2);
    await e.advance(30_000);
    const before = a.getState();
    a.close();
    const b = e.make();
    await b.ready();
    const after = b.getState();
    expect(after.phase).toBe("in_section");
    expect(after.deadlineAt!.getTime()).toBe(before.deadlineAt!.getTime());
    expect(after.answers[q.id]).toBe(2);
    expect(after.remainingMs).toBe(4 * 60_000 - 30_000);
    expect(after.section!.id).toBe(before.section!.id);
    b.close();
  });

  it("pause freezes the clock and survives a refresh", async () => {
    const e = setup();
    const a = e.make();
    await a.ready();
    await a.begin();
    await e.advance(60_000);
    await a.pause();
    expect(a.getState().paused).toBe(true);
    expect(a.getState().remainingMs).toBe(3 * 60_000);
    await e.advance(120_000);
    const q = a.getState().section!.questions[0]!;
    await a.answer(q.id, 0);
    expect(a.getState().answers[q.id]).toBeUndefined();
    a.close();
    const b = e.make();
    await b.ready();
    expect(b.getState().paused).toBe(true);
    expect(b.getState().remainingMs).toBe(3 * 60_000);
    await b.resume();
    expect(b.getState().paused).toBe(false);
    expect(b.getState().remainingMs).toBe(3 * 60_000);
    b.close();
  });

  it("readiness: 31 seconds offline disqualifies once, 10 seconds does not", async () => {
    const e = setup({ mode: "readiness" });
    const s = e.make();
    await s.ready();
    await s.begin();
    e.setOnline(false);
    await e.advance(10_000);
    e.setOnline(true);
    await e.advance(60_000);
    expect(s.getState().disqualified).toEqual([]);
    e.setOnline(false);
    await e.advance(31_000);
    expect(s.getState().disqualified).toEqual(["network_loss"]);
    e.setOnline(true);
    e.setOnline(false);
    await e.advance(40_000);
    const active = await e.store.getActive();
    expect(active!.disqualified).toEqual(["network_loss"]);
    s.close();
  });

  it("readiness: the offline countdown runs from the first drop", async () => {
    const e = setup({ mode: "readiness" });
    const s = e.make();
    await s.ready();
    await s.begin();
    e.setOnline(false);
    await e.advance(20_000);
    // A repeated offline event does not restart the countdown.
    e.setOnline(false);
    await e.advance(11_000);
    expect(s.getState().disqualified).toEqual(["network_loss"]);
    s.close();
  });

  it("readiness: keeps a network loss the server rejected offline and sends it once back online", async () => {
    const net = { down: false };
    const calls: string[] = [];
    const e = setup({
      mode: "readiness",
      storeWrap: (b) => ({
        ...b,
        disqualify: (id, r) => {
          calls.push(r);
          return net.down
            ? Promise.reject(new Error("offline"))
            : b.disqualify(id, r);
        },
      }),
    });
    const s = e.make();
    await s.ready();
    await s.begin();
    net.down = true;
    e.setOnline(false);
    await e.advance(31_000);
    await s.ready();
    expect(calls).toEqual(["network_loss"]);
    expect(s.getState().disqualified).toEqual(["network_loss"]);
    expect(s.getState().phase).toBe("in_section");
    expect(s.getState().error).toBeNull();
    expect((await e.store.getActive())!.disqualified).toEqual([]);
    net.down = false;
    e.setOnline(true);
    await s.ready();
    expect((await e.store.getActive())!.disqualified).toEqual(["network_loss"]);
    for (let i = 0; i < 6; i++) await answerSection(s, true);
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.report!.readinessValid).toBe(false);
    expect(e.memState.sessions[0]!.disqualified).toEqual(["network_loss"]);
    s.close();
  });

  it("readiness: a loss still pending is sent before the run finishes", async () => {
    const net = { down: false };
    const e = setup({
      mode: "readiness",
      storeWrap: (b) => ({
        ...b,
        disqualify: (id, r) =>
          net.down
            ? Promise.reject(new Error("offline"))
            : b.disqualify(id, r),
      }),
    });
    const s = e.make();
    await s.ready();
    await s.begin();
    net.down = true;
    e.setOnline(false);
    await e.advance(31_000);
    // Back online, but the first retry still fails (flaky connection).
    e.setOnline(true);
    await s.ready();
    expect((await e.store.getActive())!.disqualified).toEqual([]);
    // A pause re-reads the server session; the local loss must survive it.
    await s.pause();
    await s.resume();
    expect(s.getState().disqualified).toContain("network_loss");
    for (let i = 0; i < 5; i++) await answerSection(s, true);
    for (const q of s.getState().section!.questions) await s.answer(q.id, q.answer);
    expect(e.memState.sessions[0]!.disqualified).not.toContain("network_loss");
    // The server takes it only now, while the last section closes.
    net.down = false;
    await s.moveOn();
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.report!.readinessValid).toBe(false);
    expect(e.memState.sessions[0]!.disqualified).toContain("network_loss");
    s.close();
  });

  it("readiness: a clean run finishes valid", async () => {
    const e = setup({ mode: "readiness" });
    const s = e.make();
    await s.ready();
    await s.begin();
    e.setOnline(false);
    await e.advance(10_000);
    e.setOnline(true);
    for (let i = 0; i < 6; i++) await answerSection(s, i % 2 === 0);
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.mode).toBe("readiness");
    expect(st.disqualified).toEqual([]);
    expect(st.report!.readinessValid).toBe(true);
    s.close();
  });

  it("readiness: a run with a pause or a device disqualification finishes invalid", async () => {
    for (const kind of ["pause", "device"] as const) {
      const e = setup({ mode: "readiness" });
      const s = e.make();
      await s.ready();
      await s.begin();
      if (kind === "pause") {
        await s.pause();
        await s.resume();
      } else {
        await s.disqualify("device");
      }
      for (let i = 0; i < 6; i++) await answerSection(s, true);
      const st = s.getState();
      expect(st.phase).toBe("finished");
      expect(st.disqualified).toEqual([kind]);
      expect(st.report!.readinessValid).toBe(false);
      s.close();
    }
  });

  it("readiness pause is recorded, and device disqualification passes through", async () => {
    const e = setup({ mode: "readiness" });
    const s = e.make();
    await s.ready();
    await s.begin();
    await s.disqualify("device");
    await s.pause();
    expect(s.getState().disqualified.sort()).toEqual(["device", "pause"]);
    s.close();
  });

  it("is no_inventory when the inventory is exposed", async () => {
    const state = createMemorySimState();
    const probe = setup({ state });
    for (const sec of probe.bank.sections) state.exposures.add(sec.id);
    const s = probe.make();
    await s.ready();
    expect(s.getState().phase).toBe("no_inventory");
    await s.begin();
    expect(s.getState().phase).toBe("no_inventory");
    s.close();
  });

  it("abandons and shows no_inventory when no fresh section is left mid-run", async () => {
    let calls = 0;
    const e = setup({
      storeWrap: (st) => ({
        ...st,
        serverNow: () => st.serverNow(),
        start: (i) => st.start(i),
        openSection: (i) => st.openSection(i),
        saveAnswer: (i) => st.saveAnswer(i),
        closeSection: (id, p) => st.closeSection(id, p),
        pause: (id) => st.pause(id),
        resume: (id) => st.resume(id),
        disqualify: (id, r) => st.disqualify(id, r),
        finish: (id, a) => st.finish(id, a),
        getActive: () => st.getActive(),
        listSessions: () => st.listSessions(),
        exposedSectionIds: async () => {
          calls++;
          const ids = await st.exposedSectionIds();
          if (calls === 1) return ids;
          return new Set(e.bank.sections.map((x) => x.id));
        },
      }),
    });
    const s = e.make();
    await s.ready();
    expect(s.getState().phase).toBe("preflight");
    await s.begin();
    expect(s.getState().phase).toBe("no_inventory");
    expect(await e.store.getActive()).toBeNull();
    expect((await e.store.listSessions())[0]!.status).toBe("abandoned");
    s.close();
  });

  it("abandon returns to preflight", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    await s.begin();
    await s.abandon();
    expect(s.getState().phase).toBe("preflight");
    expect(await e.store.getActive()).toBeNull();
    s.close();
  });
  it("drops a late answer the server rejected from the local state and the report", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    await s.begin();
    const q = s.getState().section!.questions[0]!;
    // Server deadline passes before the one-second ticker fires.
    e.clock.t += 4 * 60_000 + 500;
    await s.answer(q.id, q.answer);
    await e.flush();
    expect(s.getState().position).toBe(2);
    expect(s.getState().answers[q.id]).toBeUndefined();
    const active = await e.store.getActive();
    expect(active!.sections[0]!.closeReason).toBe("expired");
    expect(active!.answers.find((a) => a.questionId === q.id)).toBeUndefined();
    for (let i = 1; i < 6; i++) await answerSection(s, true);
    const st = s.getState();
    expect(st.phase).toBe("finished");
    expect(st.report!.sections[0]!.unanswered).toBe(4);
    s.close();
  });

  it("reverts the local choice when saving fails", async () => {
    let fail = false;
    const e = setup({
      storeWrap: (b) => ({
        ...b,
        saveAnswer: (i) =>
          fail ? Promise.reject(new Error("boom")) : b.saveAnswer(i),
      }),
    });
    const s = e.make();
    await s.ready();
    await s.begin();
    const qs = s.getState().section!.questions;
    const q0 = qs[0]!;
    const q1 = qs[1]!;
    await s.answer(q0.id, q0.answer);
    fail = true;
    await s.answer(q0.id, (q0.answer + 1) % 4);
    expect(s.getState().answers[q0.id]).toBe(q0.answer);
    await s.answer(q1.id, q1.answer);
    expect(s.getState().answers[q1.id]).toBeUndefined();
    s.close();
  });

  it("abandon after finishing returns to preflight, not error", async () => {
    const e = setup();
    const s = e.make();
    await s.ready();
    await s.begin();
    for (let i = 0; i < 6; i++) await answerSection(s, true);
    expect(s.getState().phase).toBe("finished");
    await s.abandon();
    // The finished run used up the fresh inventory, so no_inventory is correct here.
    expect(["preflight", "no_inventory"]).toContain(s.getState().phase);
    expect(s.getState().error).toBeNull();
    s.close();
  });
});

describe("review fixes (Codex, 2026-12-13)", () => {
  it("sends only the flag so a stale tab cannot overwrite a newer answer", async () => {
    let base!: SimStore;
    const calls: Parameters<SimStore["saveAnswer"]>[0][] = [];
    const e = setup({
      storeWrap: (store) => {
        base = store;
        return {
          ...store,
          saveAnswer: (input) => {
            calls.push(input);
            return store.saveAnswer(input);
          },
        };
      },
    });
    const s = e.make();
    await s.ready();
    await s.begin();
    const q = s.getState().section!.questions[0]!;
    await s.answer(q.id, 0);
    const id = s.getState().sessionId!;
    await base.saveAnswer({
      sessionId: id,
      position: 1,
      questionId: q.id,
      choice: 3,
      outcome: q.answer === 3 ? "correct" : "incorrect",
      flagged: false,
    });
    await s.toggleFlag(q.id);
    expect(calls.at(-1)).toMatchObject({
      questionId: q.id,
      choice: null,
      outcome: null,
      flagged: true,
    });
    expect((await base.getActive())!.answers[0]).toMatchObject({
      choice: 3,
      flagged: true,
    });
    s.close();
  });

  it("does not close a section early when the device clock jumps forward", async () => {
    const e = setup();
    let skew = 0;
    const s = e.make(() => new Date(e.clock.t + skew));
    await s.ready();
    await s.begin();
    skew = 20 * 60_000;
    await e.advance(1_000);
    expect(s.getState().phase).toBe("in_section");
    expect(s.getState().position).toBe(1);
    expect(s.getState().remainingMs).toBeGreaterThan(0);
  });

  it("keeps an unsent network loss across a refresh", async () => {
    const mem = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    try {
      const e = setup({
        mode: "readiness",
        storeWrap: (base: SimStore): SimStore => ({
          ...base,
          disqualify: async () => {
            throw new StoreError("offline");
          },
        }),
      });
      const s = e.make();
      await s.ready();
      await s.begin("readiness");
      e.setOnline(false);
      await e.advance(31_000);
      expect(s.getState().disqualified).toContain("network_loss");
      s.close();
      const again = e.make();
      await again.ready();
      expect(again.getState().disqualified).toContain("network_loss");
      again.close();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps the outage start across a refresh before the loss threshold", async () => {
    const mem = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    try {
      const e = setup({ mode: "readiness" });
      const first = e.make();
      await first.ready();
      await first.begin("readiness");
      e.setOnline(false);
      await e.advance(20_000);
      first.close();

      const resumed = e.make();
      await resumed.ready();
      await e.advance(11_000);
      expect(resumed.getState().disqualified).toContain("network_loss");
      resumed.close();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("waits for server time when a forward clock jump triggers an early check", async () => {
    let failTime = false;
    const e = setup({
      storeWrap: (base) => ({
        ...base,
        serverNow: () =>
          failTime ? Promise.reject(new Error("offline")) : base.serverNow(),
      }),
    });
    let skew = 0;
    const s = e.make(() => new Date(e.clock.t + skew));
    await s.ready();
    await s.begin();
    skew = 20 * 60_000;
    failTime = true;
    await e.advance(1_000);
    expect(s.getState().position).toBe(1);
    expect((await e.store.getActive())!.sections[0]!.closedAt).toBeNull();
    failTime = false;
    skew = 0;
    await e.advance(1_000);
    expect(s.getState().position).toBe(1);
    s.close();
  });

  it("reconciles an unattended deadline and disqualifies readiness continuity", async () => {
    const e = setup({ mode: "readiness" });
    const first = e.make();
    await first.ready();
    await first.begin("readiness");
    first.close();
    e.clock.t += 5 * 60_000;

    const resumed = e.make();
    await resumed.ready();
    expect(resumed.getState().position).toBe(2);
    expect(resumed.getState().disqualified).toContain("pause");
    expect((await e.store.getActive())!.sections[0]!.closeReason).toBe("expired");
    resumed.close();
  });

  it("reconciles an offline expiry after reconnect instead of staying in error", async () => {
    let offline = false;
    const e = setup({
      storeWrap: (base) => ({
        ...base,
        closeSection: (id, position) =>
          offline
            ? Promise.reject(new Error("offline"))
            : base.closeSection(id, position),
      }),
    });
    const s = e.make();
    await s.ready();
    await s.begin();
    offline = true;
    e.setOnline(false);
    await e.advance(5 * 60_000);
    expect(s.getState().phase).toBe("error");
    expect(s.getState().error).toBe("offline");
    offline = false;
    e.setOnline(true);
    await s.ready();
    expect(s.getState().phase).toBe("in_section");
    expect(s.getState().position).toBe(2);
    expect(s.getState().error).toBeNull();
    s.close();
  });

  it("checks the resumed device before an expired final section can finish", async () => {
    const e = setup({ mode: "readiness" });
    const first = e.make();
    await first.ready();
    await first.begin("readiness");
    for (let i = 0; i < 5; i++) await answerSection(first, true);
    first.close();
    e.clock.t += 7 * 60_000;

    const phone = e.make(() => new Date(e.clock.t), false);
    await phone.ready();
    expect(phone.getState().phase).toBe("finished");
    expect(phone.getState().disqualified).toContain("device");
    expect(phone.getState().report!.readinessValid).toBe(false);
    phone.close();
  });
});
