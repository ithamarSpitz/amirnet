import { describe, expect, it } from "vitest";
import { StoreError, type OpportunityInput } from "./learningStore";
import { createMemoryStore } from "./memoryStore";

function setup(start = "2027-01-10T10:00:00Z") {
  let t = new Date(start);
  const store = createMemoryStore({ now: () => t });
  return { store, set: (iso: string) => (t = new Date(iso)) };
}

const opp: OpportunityInput = {
  taskSlotId: "slot-1",
  attemptOrdinal: 1,
  itemId: "item-1",
  itemVersion: 1,
  evidenceType: "recall",
  phase: "initial",
  familyId: "fam-1",
  senseIds: ["s1", "s2"],
};

const OP1 = "00000000-0000-4000-8000-000000000001";
const OP2 = "00000000-0000-4000-8000-000000000002";
const OP3 = "00000000-0000-4000-8000-000000000003";
const MISSING = "00000000-0000-4000-8000-0000000000ff";

const answer = (opportunityId: string, operationId: string) => ({
  opportunityId,
  operationId,
  outcome: "correct" as const,
  confidence: "knew" as const,
  aided: false,
});

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof StoreError) return e.code;
    throw e;
  }
  return "resolved";
}

describe("settings", () => {
  it("rejects missing weekday and reads back valid settings", async () => {
    const { store } = setup();
    expect(await store.getSettings()).toBeNull();
    const missing = { examDate: null, reminderTime: "19:00" } as unknown as Parameters<
      typeof store.saveSettings
    >[0];
    expect(await code(store.saveSettings(missing))).toBe("missing_setting");
    const saved = await store.saveSettings({
      examDate: "2027-03-01",
      simulationWeekday: 5,
      reminderTime: "19:00",
    });
    expect(await store.getSettings()).toEqual(saved);
    expect(saved.setupCompletedAt).toEqual(new Date("2027-01-10T10:00:00Z"));
  });

  it("rejects an out-of-range weekday and writes nothing", async () => {
    const { store } = setup();
    expect(
      await code(store.saveSettings({ examDate: null, simulationWeekday: 7, reminderTime: "19:00" })),
    ).toBe("invalid_input");
    expect(await store.getSettings()).toBeNull();
  });
});

describe("plans", () => {
  const tasks = [
    { id: "a", kind: "due_review" as const, minutes: 5 },
    { id: "b", kind: "simulation_obligation" as const, minutes: 20 },
  ];

  it("keeps the first plan per study day and starts a new day after Israel midnight", async () => {
    const { store, set } = setup("2027-01-10T10:00:00Z");
    const id = await store.savePlan(tasks);
    expect(await store.savePlan([{ id: "z", kind: "due_review", minutes: 1 }])).toBe(id);
    const plan = await store.getPlan("2027-01-10");
    expect(plan?.tasks.map((t) => t.taskId)).toEqual(["a", "b"]);
    expect(plan?.tasks.map((t) => t.position)).toEqual([1, 2]);
    set("2027-01-10T22:30:00Z"); // 00:30 on the 11th in Israel
    const next = await store.savePlan(tasks);
    expect(next).not.toBe(id);
    expect((await store.getPlan("2027-01-11"))?.id).toBe(next);
  });

  it("distinguishes malformed tasks from constraint violations", async () => {
    const { store } = setup();
    const blankId = [{ id: "", kind: "due_review", minutes: 1 }] as Parameters<
      typeof store.savePlan
    >[0];
    expect(await code(store.savePlan(blankId))).toBe("invalid_tasks");
    expect(
      await code(store.savePlan([{ id: "a", kind: "server_only_pending", minutes: 1 }])),
    ).toBe("invalid_input");
    expect(await code(store.savePlan([{ ...tasks[0]!, minutes: -1 }]))).toBe("invalid_input");
    expect(await code(store.savePlan([tasks[0]!, tasks[0]!]))).toBe("invalid_input");
    expect(await store.getPlan("2027-01-10")).toBeNull();
  });

  it("completes a task idempotently", async () => {
    const { store, set } = setup();
    const id = await store.savePlan(tasks);
    await store.completeTask(id, "a");
    set("2027-01-10T11:00:00Z");
    await store.completeTask(id, "a");
    const t = (await store.getPlan("2027-01-10"))?.tasks[0];
    expect(t?.status).toBe("done");
    expect(t?.completedAt).toEqual(new Date("2027-01-10T10:00:00Z"));
    expect(await code(store.completeTask(id, "nope"))).toBe("not_found");
    expect(await code(store.completeTask(MISSING, "a"))).toBe("not_found");
    expect(await code(store.completeTask("not-a-uuid", "a"))).toBe("invalid_input");
  });

  it("does not change a task when the completion clock fails", async () => {
    let clockFails = false;
    const store = createMemoryStore({
      now: () => {
        if (clockFails) throw new Error("boom");
        return new Date("2027-01-10T10:00:00Z");
      },
    });
    const id = await store.savePlan(tasks);
    clockFails = true;
    expect(await code(store.completeTask(id, "a"))).toBe("unknown");
    expect((await store.getPlan("2027-01-10"))?.tasks[0]).toMatchObject({
      status: "pending",
      completedAt: null,
    });
  });
});

describe("opportunities and attempts", () => {
  it("returns the same id for the same slot", async () => {
    const { store } = setup();
    const id = await store.allocateOpportunity(opp);
    expect(await store.allocateOpportunity(opp)).toBe(id);
    expect(await store.allocateOpportunity({ ...opp, attemptOrdinal: 2 })).not.toBe(id);
  });

  it("handles repeated and conflicting submissions", async () => {
    const { store } = setup();
    const id = await store.allocateOpportunity(opp);
    const other = await store.allocateOpportunity({ ...opp, attemptOrdinal: 2 });
    const first = await store.submitAttempt(answer(id, OP1));
    expect(await store.submitAttempt(answer(id, OP1))).toEqual(first);
    expect(await code(store.submitAttempt(answer(id, OP2)))).toBe("already_answered");
    expect(await code(store.submitAttempt(answer(other, OP1)))).toBe("operation_conflict");
    expect(await code(store.submitAttempt(answer(MISSING, OP3)))).toBe("not_found");
  });

  it("rejects invalid input without writing", async () => {
    const { store } = setup();
    expect(await code(store.allocateOpportunity({ ...opp, senseIds: [] }))).toBe("invalid_input");
    expect(await code(store.allocateOpportunity({ ...opp, itemVersion: 0 }))).toBe("invalid_input");
    const id = await store.allocateOpportunity(opp);
    const badOutcome = { ...answer(id, OP1), outcome: "bogus" } as unknown as Parameters<
      typeof store.submitAttempt
    >[0];
    expect(await code(store.submitAttempt(badOutcome))).toBe("invalid_input");
    expect(await store.listEvidenceEvents()).toEqual([]);
    const first = await store.submitAttempt(answer(id, OP1));
    expect(await store.submitAttempt(badOutcome)).toEqual(first);
  });

  it("rejects malformed top-level inputs with StoreError", async () => {
    const { store } = setup();
    const missingOpportunity = undefined as unknown as Parameters<
      typeof store.allocateOpportunity
    >[0];
    const nullOpportunity = null as unknown as Parameters<typeof store.allocateOpportunity>[0];
    const missingAttempt = undefined as unknown as Parameters<typeof store.submitAttempt>[0];
    const nullAttempt = null as unknown as Parameters<typeof store.submitAttempt>[0];

    expect(await code(store.allocateOpportunity(missingOpportunity))).toBe("invalid_input");
    expect(await code(store.allocateOpportunity(nullOpportunity))).toBe("invalid_input");
    expect(await code(store.submitAttempt(missingAttempt))).toBe("invalid_input");
    expect(await code(store.submitAttempt(nullAttempt))).toBe("invalid_input");
  });

  it("rejects malformed uuids without writing and accepts Postgres uuid spellings", async () => {
    const { store } = setup();
    const id = await store.allocateOpportunity(opp);
    expect(await code(store.submitAttempt(answer(id, "op-1")))).toBe("invalid_input");
    expect(await code(store.submitAttempt(answer("missing", OP1)))).toBe("invalid_input");
    expect(await store.listEvidenceEvents()).toEqual([]);
    const first = await store.submitAttempt(answer(id, OP1));
    const braced = `{${OP1.toUpperCase().replace(/-/g, "")}}`;
    expect(await store.submitAttempt(answer(id.toUpperCase(), braced))).toEqual(first);
  });

  it("rejects clock failures with a StoreError", async () => {
    const store = createMemoryStore({
      now: () => {
        throw new Error("boom");
      },
    });
    expect(await code(store.serverNow())).toBe("unknown");
  });

  it("lists one event per sense for initial and none for practice", async () => {
    const { store, set } = setup();
    const id = await store.allocateOpportunity(opp);
    const practice = await store.allocateOpportunity({ ...opp, taskSlotId: "p", phase: "practice" });
    set("2027-01-10T12:00:00Z");
    await store.submitAttempt(answer(id, OP1));
    await store.submitAttempt(answer(practice, OP2));
    const events = await store.listEvidenceEvents();
    expect(events.map((e) => e.senseId)).toEqual(["s1", "s2"]);
    expect(events[0]).toMatchObject({
      phase: "initial",
      evidenceType: "recall",
      outcome: "correct",
      confidence: "knew",
      aided: false,
      itemFamilyId: "fam-1",
      itemValid: true,
    });
    expect(events[0]?.submittedAt).toEqual(new Date("2027-01-10T12:00:00Z"));
  });
});

describe("unlocks", () => {
  it("keeps the first time, rejects unknown countries, returns copies", async () => {
    const { store, set } = setup();
    const first = await store.recordUnlock("italy");
    set("2027-01-11T10:00:00Z");
    const again = await store.recordUnlock("italy");
    expect(again.unlockedAt).toEqual(first.unlockedAt);
    expect(await code(store.recordUnlock("france"))).toBe("not_found");
    again.unlockedAt.setFullYear(1999);
    (await store.listUnlocks())[0]!.countryId = "x";
    const list = await store.listUnlocks();
    expect(list).toEqual([{ countryId: "italy", unlockedAt: new Date("2027-01-10T10:00:00Z") }]);
  });
});

describe("learning days", () => {
  const tasks = [{ id: "a", kind: "due_review" as const, minutes: 1 }];

  it("numbers days, allows several per date, and is idempotent", async () => {
    const { store } = setup();
    expect(await store.getCurrentPlan()).toBeNull();
    const d1 = await store.startLearningDay(0, tasks);
    expect(await store.startLearningDay(0, [])).toBe(d1);
    const d2 = await store.startLearningDay(1, tasks);
    expect(d2).not.toBe(d1);
    const cur = await store.getCurrentPlan();
    expect([cur?.id, cur?.seq, cur?.localDay]).toEqual([d2, 2, "2027-01-10"]);
    expect((await store.getPlanBySeq(1))?.id).toBe(d1);
    expect(await store.getPlanBySeq(3)).toBeNull();
    expect((await store.getPlan("2027-01-10"))?.id).toBe(d2);
    expect(await store.savePlan([])).toBe(d2);
    expect((await store.listLearningDays()).map((d) => [d.seq, d.pending, d.done])).toEqual([
      [1, 1, 0],
      [2, 1, 0],
    ]);
  });

  it("rejects a stale or skipping afterSeq", async () => {
    const { store } = setup();
    await store.startLearningDay(0, tasks);
    expect(await code(store.startLearningDay(2, tasks))).toBe("out_of_order");
    expect(await code(store.startLearningDay(-1, tasks))).toBe("invalid_input");
    expect(await code(store.startLearningDay(1, [{ id: "", kind: "due_review", minutes: 1 }]))).toBe(
      "invalid_tasks",
    );
  });

  it("marks a day assessed once", async () => {
    const { store, set } = setup();
    const id = await store.startLearningDay(0, tasks);
    await store.markDayAssessed(id);
    const first = (await store.getCurrentPlan())!.assessedAt;
    expect(first).not.toBeNull();
    set("2027-01-10T12:00:00Z");
    await store.markDayAssessed(id);
    expect((await store.getCurrentPlan())!.assessedAt).toEqual(first);
    expect(await code(store.markDayAssessed(MISSING))).toBe("not_found");
  });

  it("lists a plan's attempts by slot prefix and seen families in any phase", async () => {
    const { store } = setup();
    const p1 = await store.startLearningDay(0, tasks);
    const p2 = await store.startLearningDay(1, tasks);
    for (const [slot, phase, fam] of [
      [`${p1}:a|e1`, "initial", "f1"],
      [`${p2}:a|e1`, "practice", "f2"],
    ] as const) {
      const o = await store.allocateOpportunity({ ...opp, taskSlotId: slot, phase, familyId: fam });
      await store.submitAttempt(answer(o, crypto.randomUUID()));
    }
    expect((await store.listPlanAttempts(p1)).map((a) => a.taskSlotId)).toEqual([`${p1}:a|e1`]);
    expect((await store.listPlanAttempts(p2)).map((a) => a.phase)).toEqual(["practice"]);
    expect(await code(store.listPlanAttempts(MISSING))).toBe("not_found");
    const seen = await store.listSeenFamilies();
    expect(seen.map((s) => `${s.senseId}/${s.familyId}`).sort()).toEqual([
      "s1/f1",
      "s1/f2",
      "s2/f1",
      "s2/f2",
    ]);
  });
});

describe("spelling errors", () => {
  async function wrong(
    s: ReturnType<typeof setup>,
    o: {
      item?: string;
      outcome?: "incorrect" | "correct";
      evidence?: "recall" | "comprehension";
      ordinal?: number;
      aided?: boolean;
      slot?: string;
      plan?: string;
    } = {},
  ) {
    const plan =
      o.plan ??
      (await s.store
        .startLearningDay(0, [{ id: "t", kind: "due_review", minutes: 1 }])
        .catch(async () => (await s.store.getCurrentPlan())!.id));
    const id = await s.store.allocateOpportunity({
      ...opp,
      taskSlotId: o.slot ?? `${plan}:t|x`,
      attemptOrdinal: o.ordinal ?? 1,
      itemId: o.item ?? "item-1",
      evidenceType: o.evidence ?? "recall",
      senseIds: ["s1", "s2"],
    });
    await s.store.submitAttempt({
      opportunityId: id,
      operationId: crypto.randomUUID(),
      outcome: o.outcome ?? "incorrect",
      confidence: null,
      aided: o.aided ?? false,
    });
    return { id, plan };
  }
  const rec = (
    s: ReturnType<typeof setup>,
    id: string,
    categories = ["vowel", "phonetic"],
    typo = false,
  ) => s.store.recordSpellingError({ opportunityId: id, categories, typo });

  it("fills source, sense, plan and aided on the server side", async () => {
    const s = setup();
    const a = await wrong(s, { ordinal: 1, aided: true });
    const b = await wrong(s, { ordinal: 2, item: "gen:spell-practice:x" });
    const c = await wrong(s, { ordinal: 3, item: "gen:spell-transfer:y" });
    await rec(s, a.id, ["phonetic", "vowel", "vowel"]);
    await rec(s, b.id);
    await rec(s, c.id);
    const { recent, counts } = await s.store.listSpellingErrors();
    expect(recent.map((r) => r.source).sort()).toEqual([
      "spell_practice",
      "spell_transfer",
      "study",
    ]);
    const first = recent.find((r) => r.opportunityId === a.id)!;
    expect(first).toMatchObject({
      senseId: "s1",
      planId: a.plan,
      aided: true,
      localDay: "2027-01-10",
      categories: ["phonetic", "vowel"],
    });
    expect(counts).toEqual([]);
  });

  it("is idempotent", async () => {
    const s = setup();
    const a = await wrong(s);
    await rec(s, a.id);
    await rec(s, a.id, ["other"], true);
    const { recent } = await s.store.listSpellingErrors();
    expect(recent).toHaveLength(1);
    expect(recent[0]!.categories).toEqual(["phonetic", "vowel"]);
  });

  it("refuses bad inputs", async () => {
    const s = setup();
    const ok = await wrong(s);
    const right = await wrong(s, { ordinal: 2, outcome: "correct" });
    const comp = await wrong(s, { ordinal: 3, evidence: "comprehension" });
    const noPlan = await wrong(s, { ordinal: 4, slot: "diagnosis|1" });
    const noAttempt = await s.store.allocateOpportunity({
      ...opp,
      taskSlotId: `${ok.plan}:t|y`,
    });
    const code = (p: Promise<unknown>) =>
      p.then(
        () => "ok",
        (e: StoreError) => e.code,
      );
    expect(await code(rec(s, MISSING))).toBe("not_found");
    expect(await code(rec(s, noAttempt))).toBe("not_found");
    expect(await code(rec(s, noPlan.id))).toBe("not_found");
    expect(await code(rec(s, right.id))).toBe("invalid_input");
    expect(await code(rec(s, comp.id))).toBe("invalid_input");
    expect(await code(rec(s, ok.id, ["nope"]))).toBe("invalid_input");
    expect(await code(rec(s, ok.id, []))).toBe("invalid_input");
  });

  it("expires 720 hours after the attempt, even when recorded late", async () => {
    const s = setup();
    const a = await wrong(s);
    s.set("2027-02-08T09:59:59Z"); // 719h59m59s later
    await rec(s, a.id);
    expect((await s.store.listSpellingErrors()).recent).toHaveLength(1);
    s.set("2027-02-09T10:00:00Z");
    const r = await s.store.listSpellingErrors();
    expect(r.recent).toEqual([]);
    expect(r.counts.find((c) => c.category === "all")!.n).toBe(1);
    expect(r.counts.find((c) => c.category === "vowel")!.n).toBe(1);
    const b = await wrong(s, { ordinal: 2 });
    s.set("2027-03-12T10:00:00Z");
    await expect(rec(s, b.id)).rejects.toMatchObject({ code: "expired" });
  });

  it("refuses to record an attempt already 720 hours old", async () => {
    const s = setup();
    const a = await wrong(s);
    s.set("2027-02-09T10:00:00Z");
    await expect(rec(s, a.id)).rejects.toMatchObject({ code: "expired" });
  });

  it("purge folds, merges into counts and deletes", async () => {
    const s = setup();
    const a = await wrong(s, { ordinal: 1 });
    const b = await wrong(s, { ordinal: 2 });
    await rec(s, a.id);
    await rec(s, b.id, ["vowel"]);
    s.set("2027-02-09T10:00:00Z");
    const before = await s.store.listSpellingErrors();
    expect(await s.store.purgeSpellingDetails()).toBe(2);
    expect(await s.store.purgeSpellingDetails()).toBe(0);
    const after = await s.store.listSpellingErrors();
    expect(after).toEqual(before);
    expect(after.counts.find((c) => c.category === "all")!.n).toBe(2);
    expect(after.counts.find((c) => c.category === "vowel")!.n).toBe(2);
    expect(after.counts.find((c) => c.category === "phonetic")!.n).toBe(1);
    // A later batch merges into the existing counts.
    const c = await wrong(s, { ordinal: 3 });
    await rec(s, c.id, ["vowel"]);
    s.set("2027-03-12T10:00:00Z");
    expect(await s.store.purgeSpellingDetails()).toBe(1);
    const merged = await s.store.listSpellingErrors();
    expect(merged.counts.find((x) => x.category === "all")!.n).toBe(3);
    expect(JSON.stringify(merged)).not.toContain(a.id);
  });

  it("listPlanAttempts carries the opportunity id; plans accept spelling kinds", async () => {
    const s = setup();
    const a = await wrong(s);
    expect((await s.store.listPlanAttempts(a.plan))[0]!.opportunityId).toBe(
      a.id,
    );
    const p = await s.store.startLearningDay(1, [
      { id: "p", kind: "spelling_practice", minutes: 3 },
      { id: "q", kind: "spelling_transfer", minutes: 3 },
    ]);
    expect((await s.store.getPlanBySeq(2))!.id).toBe(p);
  });

  it("plans accept the game kind and refuse unknown kinds", async () => {
    const s = setup();
    const p = await s.store.startLearningDay(0, [
      { id: "g", kind: "game", minutes: 4 },
    ]);
    expect((await s.store.getPlanBySeq(1))!.id).toBe(p);
    await expect(
      s.store.startLearningDay(0, [{ id: "x", kind: "nope" as never, minutes: 1 }]),
    ).rejects.toThrow();
  });

  it("plans accept the grammar kinds", async () => {
    const s = setup();
    const p = await s.store.startLearningDay(0, [
      { id: "glesson:ch-g01-a", kind: "grammar_lesson", minutes: 6 },
      { id: "gcheck:ch-g01-b", kind: "grammar_check", minutes: 2 },
    ]);
    const plan = await s.store.getPlanBySeq(1);
    expect(plan!.id).toBe(p);
    expect(plan!.tasks.map((x) => x.kind)).toEqual(["grammar_lesson", "grammar_check"]);
  });
});

describe("fix reports", () => {
  const png = () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });

  it("runs the chat flow: order, images, unread, approval", async () => {
    const { store, set } = setup();
    expect(await store.fixUnreadCount()).toBe(0);
    set("2027-01-10T10:00:00Z");
    const id = await store.submitFixReport({ kind: "bug", body: "x".repeat(100), screenshot: png() });
    set("2027-01-10T10:01:00Z");
    await store.addFixComment(id, "c1");
    await store.addFixComment(id, "", png());
    set("2027-01-10T10:02:00Z");
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "why", newStatus: "explained" });
    expect(await store.fixUnreadCount()).toBe(1);
    expect((await store.listFixReports())[0]).toMatchObject({ status: "explained", unread: true });
    expect((await store.listFixReports())[0]!.preview).toHaveLength(80);
    set("2027-01-10T10:03:00Z");
    await store.markFixSeen(id);
    expect(await store.fixUnreadCount()).toBe(0);
    set("2027-01-10T10:04:00Z");
    await store.teamPostFixMessage({
      reportId: id,
      kind: "proposal",
      body: "mock",
      image: png(),
      newStatus: "proposed",
    });
    await store.addFixComment(id, "c2");
    expect(await store.fixUnreadCount()).toBe(1);
    const thread = await store.getFixThread(id);
    expect(thread.report.status).toBe("proposed");
    expect(thread.messages.map((m) => m.body)).toEqual(["c1", "", "why", "mock", "c2"]);
    expect(thread.messages.map((m) => m.imagePath !== null)).toEqual([false, true, false, true, false]);
    expect(await store.fixImageUrl(thread.messages[3]!.imagePath!)).toMatch(/^(blob:|data:image\/png)/);
    await store.approveFixProposal(id);
    const after = await store.getFixThread(id);
    expect(after.report.status).toBe("approved");
    expect(after.messages.at(-1)).toMatchObject({ author: "learner", kind: "approval" });
    expect(await code(store.approveFixProposal(id))).toBe("not_proposed");
  });

  it("a comment never changes the status; lists newest first; validates", async () => {
    const { store, set } = setup();
    const a = await store.submitFixReport({ kind: "bug", body: "a" });
    set("2027-01-10T11:00:00Z");
    const b = await store.submitFixReport({ kind: "suggestion", body: "b" });
    expect((await store.listFixReports()).map((r) => r.id)).toEqual([b, a]);
    await store.teamPostFixMessage({ reportId: a, kind: "proposal", body: "m", newStatus: "proposed" });
    await store.addFixComment(a, "looks odd");
    expect((await store.getFixThread(a)).report.status).toBe("proposed");
    await store.teamPostFixMessage({ reportId: a, kind: "reply", body: "keep", newStatus: null });
    expect((await store.getFixThread(a)).report.status).toBe("proposed");
    expect(await code(store.submitFixReport({ kind: "bug", body: "  " }))).toBe("invalid_input");
    expect(await code(store.submitFixReport({ kind: "bug", body: "x".repeat(4001) }))).toBe("invalid_input");
    expect(await code(store.addFixComment(a, ""))).toBe("invalid_input");
    expect(
      await code(store.addFixComment(a, "x", new Blob(["x"], { type: "text/plain" }))),
    ).toBe("invalid_input");
    expect(await code(store.getFixThread(OP1))).toBe("not_found");
    expect(await code(store.approveFixProposal(b))).toBe("not_proposed");
  });
});
