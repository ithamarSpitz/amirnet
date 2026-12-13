// In-memory SimStore for demo mode and tests (single user). Mirrors the SQL rules in
// supabase/migrations/20261214000100_simulations.sql, check order included.

import { StoreError } from "../data/learningStore";
import type {
  SimAnswerRow,
  SimSectionRow,
  SimSessionFull,
  SimSessionRow,
  SimStore,
} from "./simStore";

export type MemorySimState = {
  sessions: SimSessionRow[];
  sections: Map<string, SimSectionRow[]>;
  answers: Map<string, SimAnswerRow[]>;
  exposures: Set<string>;
};

export function createMemorySimState(): MemorySimState {
  return {
    sessions: [],
    sections: new Map(),
    answers: new Map(),
    exposures: new Set(),
  };
}

const REASONS = ["network_loss", "device", "aid", "exposure", "pause"];
const nonEmpty = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0;
const between = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const d = (v: Date | null) => (v ? new Date(v) : null);

const copySession = (s: SimSessionRow): SimSessionRow => ({
  ...s,
  startedAt: new Date(s.startedAt),
  finishedAt: d(s.finishedAt),
  pausedAt: d(s.pausedAt),
  disqualified: [...s.disqualified],
});
const copySection = (x: SimSectionRow): SimSectionRow => ({
  ...x,
  openedAt: new Date(x.openedAt),
  deadlineAt: new Date(x.deadlineAt),
  closedAt: d(x.closedAt),
});
const copyAnswer = (a: SimAnswerRow): SimAnswerRow => ({
  ...a,
  savedAt: new Date(a.savedAt),
});

/** Matches PostgreSQL `int`, so demo mode accepts exactly what Supabase accepts. */
const isInt32 = (n: unknown) =>
  Number.isInteger(n) && (n as number) >= -2_147_483_648 && (n as number) <= 2_147_483_647;

export function createMemorySimStore(
  opts: { now?: () => Date; state?: MemorySimState } = {},
): SimStore {
  const now = opts.now ?? (() => new Date());
  const st = opts.state ?? createMemorySimState();

  function load(id: string): SimSessionRow {
    const s = st.sessions.find((x) => x.id === id);
    if (!s) throw new StoreError("not_found");
    return s;
  }
  const secs = (id: string) => st.sections.get(id) ?? [];
  const ans = (id: string) => st.answers.get(id) ?? [];

  function full(s: SimSessionRow): SimSessionFull {
    return {
      ...copySession(s),
      sections: secs(s.id)
        .map(copySection)
        .sort((a, b) => a.position - b.position),
      answers: ans(s.id)
        .map(copyAnswer)
        .sort(
          (a, b) =>
            a.position - b.position ||
            (a.questionId < b.questionId
              ? -1
              : a.questionId > b.questionId
                ? 1
                : 0),
        ),
    };
  }

  return {
    async serverNow() {
      return new Date(now());
    },

    async start(input) {
      if (st.sessions.some((s) => s.status === "active"))
        throw new StoreError("active_exists");
      if (
        (input.mode !== "practice" && input.mode !== "readiness") ||
        !nonEmpty(input.profileId) ||
        !isInt32(input.profileVersion) ||
        !isInt32(input.bankVersion) ||
        !nonEmpty(input.algorithm)
      ) {
        throw new StoreError("invalid_input");
      }
      const t = now();
      const s: SimSessionRow = {
        id: crypto.randomUUID(),
        mode: input.mode,
        profileId: input.profileId,
        profileVersion: input.profileVersion,
        bankVersion: input.bankVersion,
        algorithm: input.algorithm,
        startedAt: new Date(t),
        finishedAt: null,
        status: "active",
        pausedAt: null,
        pausedRemainingMs: null,
        disqualified: [],
      };
      st.sessions.push(s);
      return { id: s.id, startedAt: new Date(t) };
    },

    async openSection(i) {
      const s = load(i.sessionId);
      if (s.status !== "active" || s.pausedAt) throw new StoreError("not_active");
      if (
        !between(i.position, 1, 6) ||
        !nonEmpty(i.sectionId) ||
        !nonEmpty(i.sectionType) ||
        !between(i.level, 1, 3) ||
        !between(i.minutes, 1, 60)
      ) {
        throw new StoreError("invalid_input");
      }
      const t = now();
      const list = secs(s.id);
      if (list.some((x) => x.position === i.position))
        throw new StoreError("out_of_order");
      let expirePrev: SimSectionRow | null = null;
      if (i.position > 1) {
        const prev = list.find((x) => x.position === i.position - 1);
        if (!prev) throw new StoreError("out_of_order");
        if (!prev.closedAt) {
          if (t.getTime() >= prev.deadlineAt.getTime()) expirePrev = prev;
          else throw new StoreError("out_of_order");
        }
      }
      if (st.exposures.has(i.sectionId)) throw new StoreError("exposed");
      // Everything below only runs once every check passed (the SQL rolls back on error).
      if (expirePrev) {
        expirePrev.closedAt = new Date(t);
        expirePrev.closeReason = "expired";
      }
      const deadlineAt = new Date(t.getTime() + i.minutes * 60_000);
      list.push({
        position: i.position,
        sectionId: i.sectionId,
        sectionType: i.sectionType,
        level: i.level,
        minutes: i.minutes,
        openedAt: new Date(t),
        deadlineAt,
        closedAt: null,
        closeReason: null,
      });
      st.sections.set(s.id, list);
      st.exposures.add(i.sectionId);
      return { openedAt: new Date(t), deadlineAt: new Date(deadlineAt) };
    },

    async saveAnswer(i) {
      const s = load(i.sessionId);
      if (s.status !== "active") throw new StoreError("not_active");
      if (s.pausedAt) throw new StoreError("section_closed");
      if (
        !between(i.position, 1, 6) ||
        !nonEmpty(i.questionId) ||
        typeof i.flagged !== "boolean" ||
        (i.choice === null) !== (i.outcome === null) ||
        (i.choice !== null && !between(i.choice, 0, 3)) ||
        (i.outcome !== null &&
          i.outcome !== "correct" &&
          i.outcome !== "incorrect")
      ) {
        throw new StoreError("invalid_input");
      }
      const sec = secs(s.id).find((x) => x.position === i.position);
      if (!sec) throw new StoreError("not_found");
      const t = now();
      if (
        s.pausedAt ||
        sec.closedAt ||
        t.getTime() >= sec.deadlineAt.getTime()
      ) {
        throw new StoreError("section_closed");
      }
      const list = ans(s.id);
      const existing = list.find((a) => a.questionId === i.questionId);
      if (existing && existing.position !== i.position)
        throw new StoreError("invalid_input");
      const row: SimAnswerRow = {
        position: i.position,
        questionId: i.questionId,
        // A flag-only save (null choice) keeps the answer already saved, as in SQL.
        choice: i.choice ?? existing?.choice ?? null,
        outcome: i.outcome ?? existing?.outcome ?? null,
        flagged: i.flagged,
        savedAt: new Date(t),
      };
      if (existing) Object.assign(existing, row);
      else list.push(row);
      st.answers.set(s.id, list);
      return { savedAt: new Date(t) };
    },

    async closeSection(id, position) {
      const s = load(id);
      if (s.status !== "active" || s.pausedAt)
        throw new StoreError("not_active");
      if (!between(position, 1, 6)) throw new StoreError("invalid_input");
      const sec = secs(id).find((x) => x.position === position);
      if (!sec) throw new StoreError("not_found");
      if (sec.closedAt) return sec.closeReason ?? "answered";
      const t = now();
      const reason =
        t.getTime() >= sec.deadlineAt.getTime() ? "expired" : "answered";
      sec.closedAt = new Date(t);
      sec.closeReason = reason;
      return reason;
    },

    async pause(id) {
      const s = load(id);
      if (s.status !== "active") throw new StoreError("not_active");
      if (s.pausedAt) return;
      const t = now();
      const open = secs(id)
        .filter((x) => !x.closedAt)
        .sort((a, b) => b.position - a.position)[0];
      s.pausedRemainingMs = open
        ? Math.max(0, Math.floor(open.deadlineAt.getTime() - t.getTime()))
        : null;
      s.pausedAt = new Date(t);
      if (s.mode === "readiness" && !s.disqualified.includes("pause"))
        s.disqualified.push("pause");
    },

    async resume(id) {
      const s = load(id);
      if (s.status !== "active") throw new StoreError("not_active");
      if (!s.pausedAt) return;
      const t = now();
      if (s.pausedRemainingMs !== null) {
        for (const x of secs(id)) {
          if (!x.closedAt)
            x.deadlineAt = new Date(t.getTime() + s.pausedRemainingMs);
        }
      }
      s.pausedAt = null;
      s.pausedRemainingMs = null;
    },

    async disqualify(id, reason) {
      const s = load(id);
      if (s.status !== "active") throw new StoreError("not_active");
      if (!REASONS.includes(reason)) throw new StoreError("invalid_input");
      if (!s.disqualified.includes(reason)) s.disqualified.push(reason);
    },

    async finish(id, abandon) {
      const s = load(id);
      if (s.status !== "active") throw new StoreError("not_active");
      if (typeof abandon !== "boolean") throw new StoreError("invalid_input");
      const t = now();
      let expire: SimSectionRow | null = null;
      if (!abandon) {
        // Position 6 past its deadline closes as expired, also when it ran out before a pause.
        const cutoff = s.pausedAt ?? t;
        const last = secs(id).find((x) => x.position === 6);
        if (last && !last.closedAt && cutoff.getTime() >= last.deadlineAt.getTime())
          expire = last;
        const closed =
          secs(id).filter((x) => x.closedAt).length + (expire ? 1 : 0);
        if (closed < 6) throw new StoreError("out_of_order");
      }
      if (expire) {
        expire.closedAt = new Date(Math.min(t.getTime(), (s.pausedAt ?? t).getTime()));
        expire.closeReason = "expired";
      }
      s.finishedAt = new Date(t);
      s.status = abandon ? "abandoned" : "finished";
      s.pausedAt = null;
      s.pausedRemainingMs = null;
    },

    async getActive() {
      const s = st.sessions.find((x) => x.status === "active");
      return s ? full(s) : null;
    },

    async listSessions() {
      return st.sessions
        .map((s, idx) => ({ s, idx }))
        .sort(
          (a, b) =>
            b.s.startedAt.getTime() - a.s.startedAt.getTime() || b.idx - a.idx,
        )
        .map((x) => full(x.s));
    },

    async exposedSectionIds() {
      return new Set(st.exposures);
    },
  };
}
