// SimStore over the S07-T3 SQL functions and the four select-only tables.

import { StoreError } from "../data/learningStore";
import { mapError, type DbClient } from "../data/supabaseStore";
import type {
  SimAnswerRow,
  SimCloseReason,
  SimMode,
  SimOutcome,
  SimSectionRow,
  SimSessionFull,
  SimSessionRow,
  SimStatus,
  SimStore,
} from "./simStore";

type Row = Record<string, unknown>;
const bad = (what = "unexpected response") => new StoreError("unknown", what);

function toDate(v: unknown): Date {
  const x = v instanceof Date ? new Date(v) : new Date(String(v));
  if (Number.isNaN(x.getTime())) throw bad("bad timestamp");
  return x;
}
const toDateOrNull = (v: unknown) =>
  v === null || v === undefined ? null : toDate(v);

function rows(data: unknown): Row[] {
  if (data === null || data === undefined) return [];
  const arr = Array.isArray(data) ? data : [data];
  return arr.map((r) => {
    if (typeof r !== "object" || r === null || Array.isArray(r)) throw bad();
    return r as Row;
  });
}

function firstRow(data: unknown): Row {
  const r = rows(data)[0];
  if (!r) throw bad();
  return r;
}

const scalar = (data: unknown): unknown =>
  Array.isArray(data) ? data[0] : data;

function str(v: unknown): string {
  if (typeof v !== "string") throw bad();
  return v;
}
function num(v: unknown): number {
  if (typeof v !== "number") throw bad();
  return v;
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T {
  if (typeof v !== "string" || !allowed.includes(v as T)) throw bad();
  return v as T;
}

function toSession(r: Row): SimSessionRow {
  return {
    id: str(r.id),
    mode: oneOf<SimMode>(r.mode, ["practice", "readiness"]),
    profileId: str(r.profile_id),
    profileVersion: num(r.profile_version),
    bankVersion: num(r.bank_version),
    algorithm: str(r.algorithm),
    startedAt: toDate(r.started_at),
    finishedAt: toDateOrNull(r.finished_at),
    status: oneOf<SimStatus>(r.status, ["active", "finished", "abandoned"]),
    pausedAt: toDateOrNull(r.paused_at),
    pausedRemainingMs:
      r.paused_remaining_ms === null || r.paused_remaining_ms === undefined
        ? null
        : num(r.paused_remaining_ms),
    disqualified: Array.isArray(r.disqualified) ? r.disqualified.map(str) : [],
  };
}

function toSection(r: Row): SimSectionRow {
  return {
    position: num(r.position),
    sectionId: str(r.section_id),
    sectionType: str(r.section_type),
    level: num(r.level),
    minutes: num(r.minutes),
    openedAt: toDate(r.opened_at),
    deadlineAt: toDate(r.deadline_at),
    closedAt: toDateOrNull(r.closed_at),
    closeReason:
      r.close_reason === null || r.close_reason === undefined
        ? null
        : oneOf<SimCloseReason>(r.close_reason, ["answered", "expired"]),
  };
}

function toAnswer(r: Row): SimAnswerRow {
  return {
    position: num(r.position),
    questionId: str(r.question_id),
    choice: r.choice === null || r.choice === undefined ? null : num(r.choice),
    outcome:
      r.outcome === null || r.outcome === undefined
        ? null
        : oneOf<SimOutcome>(r.outcome, ["correct", "incorrect"]),
    flagged: r.flagged === true,
    savedAt: toDate(r.saved_at),
  };
}

export function createSupabaseSimStore(client: DbClient): SimStore {
  async function guard<T>(
    run: () => PromiseLike<{
      data: unknown;
      error: { code?: string; message: string } | null;
    }>,
    map: (d: unknown) => T,
  ): Promise<T> {
    let res;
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
  const rpc = <T>(
    fn: string,
    args: Record<string, unknown> | undefined,
    map: (d: unknown) => T,
  ) => guard(() => client.rpc(fn, args), map);
  const select = <T>(table: string, map: (d: unknown) => T) =>
    guard(() => client.from(table).select("*"), map);
  const noResult = () => undefined;

  async function listFull(): Promise<SimSessionFull[]> {
    const [sessions, sections, answers] = await Promise.all([
      select("simulation_sessions", (d) =>
        rows(d).map((r) => ({ r, s: toSession(r) })),
      ),
      select("simulation_sections", (d) =>
        rows(d).map((r) => ({ id: str(r.session_id), x: toSection(r) })),
      ),
      select("simulation_answers", (d) =>
        rows(d).map((r) => ({ id: str(r.session_id), a: toAnswer(r) })),
      ),
    ]);
    return sessions
      .map(({ s }, idx) => ({ s, idx }))
      .sort(
        (a, b) =>
          b.s.startedAt.getTime() - a.s.startedAt.getTime() || b.idx - a.idx,
      )
      .map(({ s }) => ({
        ...s,
        sections: sections
          .filter((x) => x.id === s.id)
          .map((x) => x.x)
          .sort((a, b) => a.position - b.position),
        answers: answers
          .filter((x) => x.id === s.id)
          .map((x) => x.a)
          .sort(
            (a, b) =>
              a.position - b.position ||
              (a.questionId < b.questionId
                ? -1
                : a.questionId > b.questionId
                  ? 1
                  : 0),
          ),
      }));
  }

  return {
    serverNow: () => rpc("server_now", undefined, (d) => toDate(scalar(d))),

    start: (i) =>
      rpc(
        "start_simulation",
        {
          p_mode: i.mode,
          p_profile_id: i.profileId,
          p_profile_version: i.profileVersion,
          p_bank_version: i.bankVersion,
          p_algorithm: i.algorithm,
        },
        (d) => {
          const r = firstRow(d);
          return { id: str(r.session_id), startedAt: toDate(r.started_at) };
        },
      ),

    openSection: (i) =>
      rpc(
        "open_section",
        {
          p_session_id: i.sessionId,
          p_position: i.position,
          p_section_id: i.sectionId,
          p_section_type: i.sectionType,
          p_level: i.level,
          p_minutes: i.minutes,
        },
        (d) => {
          const r = firstRow(d);
          return {
            openedAt: toDate(r.opened_at),
            deadlineAt: toDate(r.deadline_at),
          };
        },
      ),

    saveAnswer: (i) =>
      rpc(
        "save_sim_answer",
        {
          p_session_id: i.sessionId,
          p_position: i.position,
          p_question_id: i.questionId,
          p_choice: i.choice,
          p_outcome: i.outcome,
          p_flagged: i.flagged,
        },
        (d) => ({ savedAt: toDate(scalar(d)) }),
      ),

    closeSection: (id, position) =>
      rpc("close_section", { p_session_id: id, p_position: position }, (d) =>
        oneOf<SimCloseReason>(scalar(d), ["answered", "expired"]),
      ),

    pause: (id) => rpc("pause_simulation", { p_session_id: id }, noResult),
    resume: (id) => rpc("resume_simulation", { p_session_id: id }, noResult),
    disqualify: (id, reason) =>
      rpc(
        "disqualify_simulation",
        { p_session_id: id, p_reason: reason },
        noResult,
      ),
    finish: (id, abandon) =>
      rpc(
        "finish_simulation",
        { p_session_id: id, p_abandon: abandon },
        noResult,
      ),

    getActive: async () =>
      (await listFull()).find((s) => s.status === "active") ?? null,
    listSessions: listFull,

    exposedSectionIds: () =>
      select(
        "simulation_exposures",
        (d) => new Set(rows(d).map((r) => str(r.section_id))),
      ),
  };
}
