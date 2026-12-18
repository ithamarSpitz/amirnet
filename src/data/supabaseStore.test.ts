import { describe, expect, it } from "vitest";
import { StoreError } from "./learningStore";
import { createSupabaseStore, type DbClient, type DbError } from "./supabaseStore";

type Call = { kind: "rpc" | "select"; name: string; args?: unknown };

function fake(opts: {
  data?: unknown;
  error?: DbError | null;
  throws?: unknown;
}) {
  const calls: Call[] = [];
  const result = () => {
    if (opts.throws !== undefined) return Promise.reject(opts.throws);
    return Promise.resolve({ data: opts.data ?? null, error: opts.error ?? null });
  };
  const client: DbClient = {
    rpc: (fn, args) => {
      calls.push({ kind: "rpc", name: fn, args });
      return result();
    },
    from: (table) => ({
      select: (columns) => {
        calls.push({ kind: "select", name: table, args: columns });
        return result();
      },
    }),
  };
  return { client, calls };
}

const TS = "2026-12-12T08:00:00+00:00";

describe("writes call the right RPC", () => {
  it("saveSettings", async () => {
    const f = fake({
      data: {
        exam_date: "2027-06-01",
        simulation_weekday: 1,
        reminder_time: "20:00:00",
        setup_completed_at: TS,
      },
    });
    await createSupabaseStore(f.client).saveSettings({
      examDate: "2027-06-01",
      simulationWeekday: 1,
      reminderTime: "20:00",
    });
    expect(f.calls).toEqual([
      {
        kind: "rpc",
        name: "save_settings",
        args: { p_exam_date: "2027-06-01", p_simulation_weekday: 1, p_reminder_time: "20:00" },
      },
    ]);
  });

  it("savePlan and completeTask", async () => {
    const tasks = [{ id: "t1", kind: "due_review" as const, minutes: 5 }];
    const f = fake({ data: "plan-1" });
    const s = createSupabaseStore(f.client);
    expect(await s.savePlan(tasks)).toBe("plan-1");
    await s.completeTask("plan-1", "t1");
    expect(f.calls).toEqual([
      { kind: "rpc", name: "save_daily_plan", args: { p_tasks: tasks } },
      { kind: "rpc", name: "complete_plan_task", args: { p_plan_id: "plan-1", p_task_id: "t1" } },
    ]);
  });

  it("allocateOpportunity", async () => {
    const f = fake({ data: "opp-1" });
    const id = await createSupabaseStore(f.client).allocateOpportunity({
      taskSlotId: "slot",
      attemptOrdinal: 1,
      itemId: "item",
      itemVersion: 2,
      evidenceType: "recall",
      phase: "initial",
      familyId: "fam",
      senseIds: ["s1", "s2"],
    });
    expect(id).toBe("opp-1");
    expect(f.calls).toEqual([
      {
        kind: "rpc",
        name: "allocate_opportunity",
        args: {
          p_task_slot_id: "slot",
          p_attempt_ordinal: 1,
          p_item_id: "item",
          p_item_version: 2,
          p_evidence_type: "recall",
          p_phase: "initial",
          p_family_id: "fam",
          p_sense_ids: ["s1", "s2"],
        },
      },
    ]);
  });

  it("submitAttempt maps the returned row", async () => {
    const f = fake({ data: { id: "att-1", submitted_at: TS } });
    const r = await createSupabaseStore(f.client).submitAttempt({
      opportunityId: "o",
      operationId: "p",
      outcome: "correct",
      confidence: "knew",
      aided: false,
    });
    expect(r).toEqual({ id: "att-1", submittedAt: new Date(TS) });
    expect(f.calls).toEqual([
      {
        kind: "rpc",
        name: "submit_attempt",
        args: {
          p_opportunity_id: "o",
          p_operation_id: "p",
          p_outcome: "correct",
          p_confidence: "knew",
          p_aided: false,
        },
      },
    ]);
  });

  it("recordUnlock", async () => {
    const f = fake({ data: { user_id: "u", country_id: "japan", unlocked_at: TS } });
    const r = await createSupabaseStore(f.client).recordUnlock("japan");
    expect(r).toEqual({ countryId: "japan", unlockedAt: new Date(TS) });
    expect(f.calls[0]).toEqual({ kind: "rpc", name: "record_unlock", args: { p_country_id: "japan" } });
  });

  it("serverNow", async () => {
    const f = fake({ data: TS });
    expect(await createSupabaseStore(f.client).serverNow()).toEqual(new Date(TS));
    expect(f.calls[0]).toEqual({ kind: "rpc", name: "server_now", args: undefined });
  });
});

describe("row mapping", () => {
  it("getSettings", async () => {
    const f = fake({
      data: [
        {
          user_id: "u",
          exam_date: "2027-06-01",
          simulation_weekday: 3,
          reminder_time: "20:00:00",
          setup_completed_at: TS,
        },
      ],
    });
    expect(await createSupabaseStore(f.client).getSettings()).toEqual({
      examDate: "2027-06-01",
      simulationWeekday: 3,
      reminderTime: "20:00:00",
      setupCompletedAt: new Date(TS),
    });
    expect(f.calls).toEqual([{ kind: "select", name: "learner_settings", args: "*" }]);
  });

  it("getSettings returns null with no row", async () => {
    expect(await createSupabaseStore(fake({ data: [] }).client).getSettings()).toBeNull();
  });

  it("getPlan", async () => {
    const f = fake({
      data: {
        id: "plan-1",
        seq: 3,
        local_day: "2026-12-12",
        assessed_at: null,
        tasks: [
          { task_id: "t1", position: 1, kind: "due_review", minutes: 5, status: "done", completed_at: TS },
          { task_id: "t2", position: 2, kind: "unassigned_new_skill", minutes: 10, status: "pending", completed_at: null },
        ],
      },
    });
    const s = createSupabaseStore(f.client);
    expect(await s.getPlan("2026-12-12")).toEqual({
      id: "plan-1",
      seq: 3,
      localDay: "2026-12-12",
      assessedAt: null,
      tasks: [
        { taskId: "t1", position: 1, kind: "due_review", minutes: 5, status: "done", completedAt: new Date(TS) },
        { taskId: "t2", position: 2, kind: "unassigned_new_skill", minutes: 10, status: "pending", completedAt: null },
      ],
    });
    expect(f.calls[0]).toEqual({ kind: "rpc", name: "get_plan", args: { p_local_day: "2026-12-12" } });
  });

  it("learning-day calls map arguments and rows", async () => {
    const f = fake({ data: "plan-2" });
    const s = createSupabaseStore(f.client);
    expect(await s.startLearningDay(1, [{ id: "a", kind: "due_review", minutes: 1 }])).toBe("plan-2");
    expect(f.calls[0]).toEqual({
      kind: "rpc",
      name: "start_learning_day",
      args: { p_after_seq: 1, p_tasks: [{ id: "a", kind: "due_review", minutes: 1 }] },
    });
    const g = fake({ data: [{ sense_id: "s1", family_id: "f1" }] });
    expect(await createSupabaseStore(g.client).listSeenFamilies()).toEqual([
      { senseId: "s1", familyId: "f1" },
    ]);
    const h = fake({
      data: [{ seq: 1, id: "p", local_day: "2026-12-12", created_at: TS, assessed_at: TS, pending: 2, done: 1 }],
    });
    expect(await createSupabaseStore(h.client).listLearningDays()).toEqual([
      { seq: 1, id: "p", localDay: "2026-12-12", createdAt: new Date(TS), assessedAt: new Date(TS), pending: 2, done: 1 },
    ]);
  });

  it("startLearningDay maps out_of_order", async () => {
    const f = fake({ data: null, error: { code: "23514", message: "out_of_order" } });
    await expect(createSupabaseStore(f.client).startLearningDay(0, [])).rejects.toMatchObject({
      code: "out_of_order",
    });
  });

  it("getPlan returns null for SQL null", async () => {
    expect(await createSupabaseStore(fake({ data: null }).client).getPlan("2026-12-12")).toBeNull();
  });

  it("listEvidenceEvents", async () => {
    const f = fake({
      data: [
        {
          id: "e1",
          user_id: "u",
          sense_id: "s1",
          phase: "initial",
          evidence_type: "recall",
          outcome: "correct",
          confidence: null,
          aided: false,
          item_family_id: "fam",
          item_valid: true,
          submitted_at: TS,
        },
      ],
    });
    expect(await createSupabaseStore(f.client).listEvidenceEvents()).toEqual([
      {
        id: "e1",
        senseId: "s1",
        phase: "initial",
        evidenceType: "recall",
        outcome: "correct",
        confidence: null,
        aided: false,
        itemFamilyId: "fam",
        itemValid: true,
        submittedAt: new Date(TS),
      },
    ]);
    expect(f.calls).toEqual([{ kind: "select", name: "evidence_events", args: "*" }]);
  });

  it("listUnlocks", async () => {
    const f = fake({ data: [{ user_id: "u", country_id: "italy", unlocked_at: TS }] });
    expect(await createSupabaseStore(f.client).listUnlocks()).toEqual([
      { countryId: "italy", unlockedAt: new Date(TS) },
    ]);
    expect(f.calls).toEqual([{ kind: "select", name: "country_unlocks", args: "*" }]);
  });
});

describe("error mapping", () => {
  const code = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      expect(e).toBeInstanceOf(StoreError);
      return (e as StoreError).code;
    }
    return "no error";
  };
  const submit = (f: ReturnType<typeof fake>) =>
    createSupabaseStore(f.client).submitAttempt({
      opportunityId: "o",
      operationId: "p",
      outcome: "correct",
      confidence: null,
      aided: false,
    });

  it("maps message codes", async () => {
    expect(await code(submit(fake({ error: { message: "already_answered", code: "23505" } })))).toBe(
      "already_answered",
    );
  });

  it("maps 28000", async () => {
    expect(await code(submit(fake({ error: { message: "x", code: "28000" } })))).toBe("not_authenticated");
  });

  it("maps a thrown TypeError and fetch messages to offline", async () => {
    expect(await code(submit(fake({ throws: new TypeError("Failed to fetch") })))).toBe("offline");
    expect(await code(submit(fake({ error: { message: "TypeError: fetch failed" } })))).toBe("offline");
  });

  it("maps check violation and invalid text to invalid_input", async () => {
    expect(await code(submit(fake({ error: { message: "bad", code: "23514" } })))).toBe("invalid_input");
    expect(await code(submit(fake({ error: { message: "bad", code: "22P02" } })))).toBe("invalid_input");
  });

  it("maps anything else to unknown", async () => {
    expect(await code(submit(fake({ error: { message: "boom", code: "XX000" } })))).toBe("unknown");
  });
});

describe("spelling errors", () => {
  it("recordSpellingError calls the RPC with the three inputs only", async () => {
    const f = fake({ data: null });
    await createSupabaseStore(f.client).recordSpellingError({
      opportunityId: "o1",
      categories: ["vowel", "phonetic"],
      typo: false,
    });
    expect(f.calls).toEqual([
      {
        kind: "rpc",
        name: "record_spelling_error",
        args: {
          p_opportunity_id: "o1",
          p_categories: ["vowel", "phonetic"],
          p_typo: false,
        },
      },
    ]);
  });

  it("listSpellingErrors maps rows and counts", async () => {
    const row = {
      opportunityId: "o1",
      senseId: "s1",
      planId: "p1",
      localDay: "2027-01-10",
      source: "spell_practice",
      aided: true,
      categories: ["vowel"],
      typo: false,
    };
    const count = {
      planId: "p1",
      source: "study",
      aided: false,
      typo: true,
      category: "all",
      n: 3,
    };
    const f = fake({ data: { recent: [row], counts: [count] } });
    const r = await createSupabaseStore(f.client).listSpellingErrors();
    expect(f.calls).toEqual([
      { kind: "rpc", name: "list_spelling_errors", args: undefined },
    ]);
    expect(r).toEqual({ recent: [row], counts: [count] });
  });

  it("listPlanAttempts maps opportunityId", async () => {
    const f = fake({
      data: [
        {
          opportunity_id: "o9",
          task_slot_id: "p:x",
          item_id: "i",
          family_id: "f",
          sense_ids: ["s"],
          evidence_type: "recall",
          phase: "practice",
          outcome: "incorrect",
          confidence: null,
          aided: false,
          submitted_at: TS,
        },
      ],
    });
    const [a] = await createSupabaseStore(f.client).listPlanAttempts("p");
    expect(a!.opportunityId).toBe("o9");
  });

  it("maps the error codes", async () => {
    for (const code of [
      "not_found",
      "expired",
      "invalid_input",
      "not_authenticated",
    ]) {
      const f = fake({ error: { message: code } });
      await expect(
        createSupabaseStore(f.client).recordSpellingError({
          opportunityId: "o",
          categories: ["other"],
          typo: false,
        }),
      ).rejects.toMatchObject({ code });
    }
    const f = fake({ error: { code: "P0001", message: "boom" } });
    await expect(
      createSupabaseStore(f.client).listSpellingErrors(),
    ).rejects.toBeInstanceOf(StoreError);
  });
});
