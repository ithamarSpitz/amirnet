// LearningStore on the Supabase SQL functions (DEC-26, DEC-27).
// The client type is a small subset of SupabaseClient so tests stay offline.

import type { EvidenceEvent } from "../core/mastery";
import type { UnlockEntry } from "../core/gate";
import {
  StoreError,
  type LearningStore,
  type SpellingSource,
  type StoredPlan,
  type StoreErrorCode,
} from "./learningStore";

export type DbError = { code?: string; message: string };
type DbResult = { data: unknown; error: DbError | null };

export type DbClient = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<DbResult>;
  from(table: string): { select(columns: string): PromiseLike<DbResult> };
};

const STORE_CODES: readonly string[] = [
  "not_authenticated",
  "not_found",
  "already_answered",
  "operation_conflict",
  "missing_setting",
  "invalid_tasks",
  "invalid_input",
  "expired",
  "version_conflict",
  "active_exists",
  "out_of_order",
  "exposed",
  "section_closed",
  "not_active",
  "offline",
  "unknown",
] satisfies StoreErrorCode[];

export function mapError(e: unknown): StoreError {
  if (e instanceof StoreError) return e;
  if (e instanceof TypeError) return new StoreError("offline", e.message);
  const err = (e ?? {}) as { code?: unknown; message?: unknown };
  const message = typeof err.message === "string" ? err.message : "";
  const code = typeof err.code === "string" ? err.code : "";
  if (STORE_CODES.includes(message)) {
    return new StoreError(message as StoreErrorCode, message);
  }
  if (code === "28000") return new StoreError("not_authenticated", message);
  if (message.includes("Failed to fetch") || message.includes("fetch failed")) {
    return new StoreError("offline", message);
  }
  if (code === "23514" || code === "22P02") {
    return new StoreError("invalid_input", message);
  }
  return new StoreError("unknown", message || undefined);
}

type Row = Record<string, unknown>;

function toPlan(d: unknown): StoredPlan | null {
  if (d === null || d === undefined) return null;
  const p = asRow(d);
  return {
    id: String(p.id),
    seq: Number(p.seq),
    localDay: String(p.local_day),
    assessedAt: p.assessed_at === null || p.assessed_at === undefined ? null : toDate(p.assessed_at),
    tasks: asRows(p.tasks).map((t) => ({
      taskId: String(t.task_id),
      position: Number(t.position),
      kind: t.kind as never,
      minutes: Number(t.minutes),
      status: t.status as "pending" | "done",
      completedAt: t.completed_at === null || t.completed_at === undefined ? null : toDate(t.completed_at),
    })),
  };
}

function toDate(v: unknown): Date {
  const d = v instanceof Date ? new Date(v) : new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new StoreError("unknown", "bad timestamp");
  return d;
}

function asRow(data: unknown): Row {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new StoreError("unknown", "unexpected response");
  }
  return data as Row;
}

function asRows(data: unknown): Row[] {
  if (data === null || data === undefined) return [];
  if (!Array.isArray(data)) throw new StoreError("unknown", "unexpected response");
  return data.map(asRow);
}

function toSettings(r: Row) {
  return {
    examDate: r.exam_date === null || r.exam_date === undefined ? null : String(r.exam_date),
    simulationWeekday: Number(r.simulation_weekday),
    reminderTime: String(r.reminder_time),
    setupCompletedAt: toDate(r.setup_completed_at),
  };
}

function toUnlock(r: Row): UnlockEntry {
  return { countryId: String(r.country_id), unlockedAt: toDate(r.unlocked_at) };
}

export function createSupabaseStore(client: DbClient): LearningStore {
  async function guard<T>(run: () => PromiseLike<DbResult>, map: (data: unknown) => T): Promise<T> {
    let res: DbResult;
    try {
      res = await run();
    } catch (e) {
      throw mapError(e);
    }
    if (res.error) throw mapError(res.error);
    try {
      return map(res.data);
    } catch (e) {
      throw mapError(e);
    }
  }

  const rpc = <T>(fn: string, args: Record<string, unknown> | undefined, map: (d: unknown) => T) =>
    guard(() => client.rpc(fn, args), map);
  const select = <T>(table: string, map: (d: unknown) => T) =>
    guard(() => client.from(table).select("*"), map);

  return {
    serverNow: () => rpc("server_now", undefined, toDate),

    getSettings: () =>
      select("learner_settings", (d) => {
        const rows = asRows(d);
        return rows.length > 0 ? toSettings(rows[0]!) : null;
      }),

    saveSettings: (s) =>
      rpc(
        "save_settings",
        {
          p_exam_date: s.examDate,
          p_simulation_weekday: s.simulationWeekday,
          p_reminder_time: s.reminderTime,
        },
        (d) => toSettings(asRow(d)),
      ),

    getPlan: (localDay) => rpc("get_plan", { p_local_day: localDay }, toPlan),

    getCurrentPlan: () => rpc("get_current_plan", undefined, toPlan),

    startLearningDay: (afterSeq, tasks) =>
      rpc("start_learning_day", { p_after_seq: afterSeq, p_tasks: tasks }, String),

    getPlanBySeq: (seq) => rpc("get_plan_by_seq", { p_seq: seq }, toPlan),

    listLearningDays: () =>
      rpc("list_learning_days", undefined, (d) =>
        asRows(d).map((r) => ({
          seq: Number(r.seq),
          id: String(r.id),
          localDay: String(r.local_day),
          createdAt: toDate(r.created_at),
          assessedAt: r.assessed_at === null || r.assessed_at === undefined ? null : toDate(r.assessed_at),
          pending: Number(r.pending),
          done: Number(r.done),
        })),
      ),

    markDayAssessed: (planId) => rpc("mark_day_assessed", { p_plan_id: planId }, () => undefined),

    listPlanAttempts: (planId) =>
      rpc("list_plan_attempts", { p_plan_id: planId }, (d) =>
        asRows(d).map((r) => ({
          opportunityId: String(r.opportunity_id),
          taskSlotId: String(r.task_slot_id),
          itemId: String(r.item_id),
          familyId: String(r.family_id),
          senseIds: Array.isArray(r.sense_ids) ? r.sense_ids.map(String) : [],
          evidenceType: r.evidence_type as "recall" | "comprehension",
          phase: r.phase as "initial" | "delayed" | "practice",
          outcome: r.outcome as never,
          confidence: (r.confidence ?? null) as never,
          aided: Boolean(r.aided),
          submittedAt: toDate(r.submitted_at),
        })),
      ),

    recordSpellingError: (e) =>
      rpc(
        "record_spelling_error",
        {
          p_opportunity_id: e.opportunityId,
          p_categories: e.categories,
          p_typo: e.typo,
        },
        () => undefined,
      ),

    listSpellingErrors: () =>
      rpc("list_spelling_errors", undefined, (d) => {
        const r = asRow(d);
        return {
          recent: asRows(r.recent).map((x) => ({
            opportunityId: String(x.opportunityId),
            senseId: String(x.senseId),
            planId: String(x.planId),
            localDay: String(x.localDay),
            source: x.source as SpellingSource,
            aided: Boolean(x.aided),
            categories: Array.isArray(x.categories)
              ? x.categories.map(String)
              : [],
            typo: Boolean(x.typo),
          })),
          counts: asRows(r.counts).map((x) => ({
            planId: String(x.planId),
            source: x.source as SpellingSource,
            aided: Boolean(x.aided),
            typo: Boolean(x.typo),
            category: String(x.category),
            n: Number(x.n),
          })),
        };
      }),

    listSeenFamilies: () =>
      rpc("list_seen_families", undefined, (d) =>
        asRows(d).map((r) => ({ senseId: String(r.sense_id), familyId: String(r.family_id) })),
      ),

    savePlan: (tasks) => rpc("save_daily_plan", { p_tasks: tasks }, String),

    completeTask: (planId, taskId) =>
      rpc("complete_plan_task", { p_plan_id: planId, p_task_id: taskId }, () => undefined),

    allocateOpportunity: (o) =>
      rpc(
        "allocate_opportunity",
        {
          p_task_slot_id: o.taskSlotId,
          p_attempt_ordinal: o.attemptOrdinal,
          p_item_id: o.itemId,
          p_item_version: o.itemVersion,
          p_evidence_type: o.evidenceType,
          p_phase: o.phase,
          p_family_id: o.familyId,
          p_sense_ids: o.senseIds,
        },
        String,
      ),

    submitAttempt: (a) =>
      rpc(
        "submit_attempt",
        {
          p_opportunity_id: a.opportunityId,
          p_operation_id: a.operationId,
          p_outcome: a.outcome,
          p_confidence: a.confidence,
          p_aided: a.aided,
        },
        (d) => {
          const r = asRow(d);
          return { id: String(r.id), submittedAt: toDate(r.submitted_at) };
        },
      ),

    listEvidenceEvents: () =>
      select("evidence_events", (d) =>
        asRows(d).map(
          (r): EvidenceEvent => ({
            id: String(r.id),
            senseId: String(r.sense_id),
            phase: r.phase as EvidenceEvent["phase"],
            evidenceType: r.evidence_type as EvidenceEvent["evidenceType"],
            outcome: r.outcome as EvidenceEvent["outcome"],
            confidence: (r.confidence ?? null) as EvidenceEvent["confidence"],
            aided: Boolean(r.aided),
            itemFamilyId: String(r.item_family_id),
            itemValid: Boolean(r.item_valid),
            submittedAt: toDate(r.submitted_at),
          }),
        ),
      ),

    listUnlocks: () => select("country_unlocks", (d) => asRows(d).map(toUnlock)),

    recordUnlock: (countryId) =>
      rpc("record_unlock", { p_country_id: countryId }, (d) => toUnlock(asRow(d))),
  };
}
