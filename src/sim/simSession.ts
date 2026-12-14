// One simulation session runs a whole simulation (spec §8, DEC-31): picks each section,
// follows the server deadline, saves every answer, moves on or expires, survives a
// refresh, records disqualifications and builds the error analysis at the end.

import { StoreError } from "../data/learningStore";
import { DEFAULT_PROFILE } from "../core/examProfile";
import type { SimBank, SimSection } from "./bank";
import {
  ALGORITHM,
  CORE_PLAN,
  NETWORK_LOSS_MS,
  canMoveOn,
  hasFreshInventory,
  nextLevel,
  pickSection,
  readinessValid,
  scaledSectionMinutes,
  type ClosedSection,
  type Level,
} from "./engine";
import { errorAnalysis, type ErrorAnalysis } from "./report";
import type {
  SimMode,
  SimOutcome,
  SimSectionRow,
  SimSessionFull,
  SimStore,
} from "./simStore";

export type SimPhase =
  "preflight" | "no_inventory" | "in_section" | "finished" | "error";

export type SimReport = ErrorAnalysis & { readinessValid: boolean };

export type SimSessionState = {
  phase: SimPhase;
  mode: SimMode;
  sessionId: string | null;
  position: number;
  section: SimSection | null;
  /** Saved and local choices for every question of the session so far. */
  answers: Record<string, number | null>;
  flagged: Record<string, boolean>;
  deadlineAt: Date | null;
  remainingMs: number;
  paused: boolean;
  report: SimReport | null;
  error: string | null;
  disqualified: string[];
};

export type Schedule = (
  fn: () => void | Promise<void>,
  ms: number,
) => () => void;

export type OnlineSource = {
  isOnline(): boolean;
  subscribe(fn: () => void): () => void;
};

export type SimSession = {
  subscribe(fn: (s: SimSessionState) => void): () => void;
  getState(): SimSessionState;
  /** Resolves when the commands queued so far (including init) have finished. */
  ready(): Promise<void>;
  begin(mode?: SimMode): Promise<void>;
  answer(questionId: string, choice: number): Promise<void>;
  toggleFlag(questionId: string): Promise<void>;
  moveOn(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  disqualify(reason: "device" | "aid"): Promise<void>;
  /** Re-read server time/state after the screen was unattended or reconnected. */
  reconcile(): Promise<void>;
  abandon(): Promise<void>;
  close(): void;
};

const TICK_MS = 1000;

const defaultSchedule: Schedule = (fn, ms) => {
  const id = setTimeout(() => void fn(), ms);
  return () => clearTimeout(id);
};

const defaultOnline: OnlineSource = {
  isOnline: () => typeof navigator === "undefined" || navigator.onLine,
  subscribe(fn) {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("online", fn);
    window.addEventListener("offline", fn);
    return () => {
      window.removeEventListener("online", fn);
      window.removeEventListener("offline", fn);
    };
  },
};

const codeOf = (e: unknown): string =>
  e instanceof StoreError ? e.code : e instanceof Error ? e.message : "unknown";

const PENDING_LOSS_KEY = "amirnet-sim-pending-loss";
const OFFLINE_SINCE_KEY = "amirnet-sim-offline-since";

type StoredOutage = { sessionId: string; since: number };

/** The pending loss survives a refresh, so a readiness run cannot shed it offline. */
function readPendingLoss(): string | null {
  try {
    return globalThis.localStorage?.getItem(PENDING_LOSS_KEY) ?? null;
  } catch {
    return null;
  }
}

function writePendingLoss(id: string | null) {
  try {
    if (id) globalThis.localStorage?.setItem(PENDING_LOSS_KEY, id);
    else globalThis.localStorage?.removeItem(PENDING_LOSS_KEY);
  } catch {
    // Storage unavailable: the in-memory copy still retries.
  }
}

function readOutage(): StoredOutage | null {
  try {
    const raw = globalThis.localStorage?.getItem(OFFLINE_SINCE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredOutage>;
    return typeof value.sessionId === "string" && typeof value.since === "number"
      ? { sessionId: value.sessionId, since: value.since }
      : null;
  } catch {
    return null;
  }
}

function writeOutage(value: StoredOutage | null) {
  try {
    if (value)
      globalThis.localStorage?.setItem(OFFLINE_SINCE_KEY, JSON.stringify(value));
    else globalThis.localStorage?.removeItem(OFFLINE_SINCE_KEY);
  } catch {
    // Storage unavailable: the in-memory timer still protects this page load.
  }
}

export function createSimSession(opts: {
  store: SimStore;
  bank: SimBank;
  mode?: SimMode;
  now?: () => Date;
  schedule?: Schedule;
  online?: OnlineSource;
  /** Supplied by the screen so a resumed readiness run is checked before finishing. */
  finePointer?: boolean;
}): SimSession {
  const { store, bank } = opts;
  const now = opts.now ?? (() => new Date());
  const schedule = opts.schedule ?? defaultSchedule;
  const online = opts.online ?? defaultOnline;
  const defaultMode: SimMode = opts.mode ?? "practice";

  const blank = (mode: SimMode): SimSessionState => ({
    phase: "preflight",
    mode,
    sessionId: null,
    position: 0,
    section: null,
    answers: {},
    flagged: {},
    deadlineAt: null,
    remainingMs: 0,
    paused: false,
    report: null,
    error: null,
    disqualified: [],
  });

  let state = blank(defaultMode);
  const listeners = new Set<(s: SimSessionState) => void>();
  let rows: SimSectionRow[] = [];
  let offsetMs = 0;
  let pausedRemainingMs: number | null = null;
  /** Choices the server has confirmed; reports and branching read only these. */
  let saved: Record<string, number | null> = {};
  /** Id of the session the store still holds as active, else null. */
  let activeId: string | null = null;
  let cancelTick: (() => void) | null = null;
  let cancelNetwork: (() => void) | null = null;
  /** Local time the connection dropped (readiness watch), else null. */
  let offlineSince: number | null = null;
  /**
   * Session id whose `network_loss` is recorded locally but not yet confirmed by
   * the server (the RPC fails while offline). Retried when back online, after a
   * save, and before finishing, so a readiness run cannot finish without it.
   */
  let pendingLoss: string | null = null;
  let closed = false;
  let queue: Promise<void> = Promise.resolve();

  function set(patch: Partial<SimSessionState>) {
    state = { ...state, ...patch };
    const snap = getState();
    for (const fn of [...listeners]) fn(snap);
  }
  function getState(): SimSessionState {
    return {
      ...state,
      answers: { ...state.answers },
      flagged: { ...state.flagged },
      disqualified: [...state.disqualified],
    };
  }
  const serverTime = () => new Date(now().getTime() + offsetMs);
  async function measureOffset() {
    offsetMs = (await store.serverNow()).getTime() - now().getTime();
  }

  function enqueue(fn: () => Promise<void>): Promise<void> {
    const run = queue.then(async () => {
      if (closed) return;
      try {
        await fn();
      } catch (e) {
        // Keep the network watch: an offline readiness run must still record its loss.
        stopTicker();
        set({ phase: "error", error: codeOf(e) });
      }
    });
    queue = run;
    return run;
  }

  function stopTicker() {
    cancelTick?.();
    cancelTick = null;
  }
  function stopNetwork(preserveOutage = false) {
    cancelNetwork?.();
    cancelNetwork = null;
    offlineSince = null;
    if (!preserveOutage) writeOutage(null);
  }
  function stopTimers(preserveOutage = false) {
    stopTicker();
    stopNetwork(preserveOutage);
  }

  // ---- bank helpers -------------------------------------------------------

  const bankSection = (id: string) => bank.sections.find((s) => s.id === id);

  function closedSections(): ClosedSection[] {
    const out: ClosedSection[] = [];
    for (const r of rows) {
      if (!r.closedAt) continue;
      const s = bankSection(r.sectionId);
      if (!s) continue;
      out.push({
        level: r.level as Level,
        allocated: s.questions.length,
        correct: s.questions.filter((q) => saved[q.id] === q.answer)
          .length,
      });
    }
    return out;
  }

  function buildReport(): SimReport {
    const closedRows = rows.filter((r) => r.closedAt);
    const sections = closedRows.flatMap((r) => {
      const s = bankSection(r.sectionId);
      return s
        ? [
            {
              position: r.position,
              type: r.sectionType,
              level: r.level,
              questions: s.questions.map((q) => ({
                id: q.id,
                answer: q.answer,
              })),
            },
          ]
        : [];
    });
    return {
      ...errorAnalysis({ sections, answers: saved }),
      readinessValid: readinessValid({
        mode: state.mode,
        status: "finished",
        disqualified: state.disqualified,
        closedPositions: closedRows.length,
      }),
    };
  }

  // ---- loading ------------------------------------------------------------

  function loadFull(full: SimSessionFull) {
    rows = full.sections.map((r) => ({ ...r }));
    pausedRemainingMs = full.pausedRemainingMs;
    const answers: Record<string, number | null> = {};
    const flagged: Record<string, boolean> = {};
    activeId = full.id;
    saved = {};
    for (const a of full.answers) {
      saved[a.questionId] = a.choice;
      answers[a.questionId] = a.choice;
      flagged[a.questionId] = a.flagged;
    }
    set({
      mode: full.mode,
      sessionId: full.id,
      answers,
      flagged,
      paused: full.pausedAt !== null,
      disqualified:
        pendingLoss === full.id && !full.disqualified.includes("network_loss")
          ? [...full.disqualified, "network_loss"]
          : [...full.disqualified],
    });
    syncNetwork();
  }

  function openRow(): SimSectionRow | undefined {
    return rows.find((r) => !r.closedAt);
  }

  function updateRemaining() {
    if (state.paused) {
      set({ remainingMs: pausedRemainingMs ?? state.remainingMs });
      return;
    }
    const d = state.deadlineAt;
    set({
      remainingMs: d ? Math.max(0, d.getTime() - serverTime().getTime()) : 0,
    });
  }

  function startTicker() {
    stopTicker();
    if (closed || state.phase !== "in_section" || state.paused) return;
    cancelTick = schedule(() => {
      cancelTick = null;
      if (closed || state.phase !== "in_section" || state.paused) return;
      updateRemaining();
      if (state.remainingMs <= 0) {
        const position = state.position;
        void enqueue(() => expire(position));
      } else {
        startTicker();
      }
    }, TICK_MS);
  }

  /**
   * Readiness network watch (spec §8): the countdown starts when the connection
   * first drops and is not restarted by later events; back online before
   * NETWORK_LOSS_MS cancels it. Reaching it records `network_loss` locally at once
   * and sends it to the server, retrying until the server has it.
   */
  function syncNetwork(reconcileOnline = false) {
    if (closed) return;
    if (online.isOnline()) {
      stopNetwork();
      void retryLoss();
      if (reconcileOnline && activeId) void session.reconcile();
      return;
    }
    if (
      !activeId ||
      state.mode !== "readiness" ||
      state.disqualified.includes("network_loss") ||
      offlineSince !== null
    ) {
      return;
    }
    const stored = readOutage();
    offlineSince =
      stored?.sessionId === activeId ? stored.since : now().getTime();
    writeOutage({ sessionId: activeId, since: offlineSince });
    const remaining = Math.max(0, NETWORK_LOSS_MS - (now().getTime() - offlineSince));
    if (remaining === 0) {
      const id = activeId;
      offlineSince = null;
      markLoss(id);
      return;
    }
    cancelNetwork = schedule(() => {
      cancelNetwork = null;
      offlineSince = null;
      if (closed || online.isOnline() || !activeId) return;
      if (state.mode !== "readiness") return;
      markLoss(activeId);
    }, remaining);
  }

  function markLoss(id: string) {
    if (state.disqualified.includes("network_loss")) return;
    pendingLoss = id;
    writePendingLoss(id);
    set({ disqualified: [...state.disqualified, "network_loss"] });
    void retryLoss();
  }

  /** Send the pending loss; throws if the server did not take it. */
  async function flushLoss() {
    const id = pendingLoss;
    if (!id) return;
    try {
      await store.disqualify(id, "network_loss");
    } catch (e) {
      // A session that is no longer active cannot take it and needs no retry.
      if (!(e instanceof StoreError && e.code === "not_active")) throw e;
    }
    if (pendingLoss === id) {
      pendingLoss = null;
      writePendingLoss(null);
    }
  }

  /** Best-effort flush in the command queue; a failure keeps it pending. */
  function retryLoss(): Promise<void> {
    if (!pendingLoss) return Promise.resolve();
    return enqueue(async () => {
      try {
        await flushLoss();
      } catch {
        // Still offline: retried on the next online event, save or finish.
      }
    });
  }

  /** Show an open section row: deadline, remaining time, ticker. */
  async function enterSection(row: SimSectionRow) {
    const section = bankSection(row.sectionId);
    if (!section) {
      set({ phase: "error", error: "bank_mismatch" });
      return;
    }
    let hasServerTime = false;
    try {
      await measureOffset();
      hasServerTime = true;
    } catch {
      // The section remains open until an authoritative server time is available.
    }
    set({
      phase: "in_section",
      position: row.position,
      section,
      deadlineAt: row.deadlineAt,
      error: null,
    });
    updateRemaining();
    if (state.paused) return;
    if (state.remainingMs <= 0 && hasServerTime) {
      await expire(row.position);
      return;
    }
    startTicker();
  }

  async function advance() {
    const open = openRow();
    if (open) return enterSection(open);
    if (rows.length >= CORE_PLAN.length) return finishSession();
    return openNext();
  }

  async function openNext() {
    const id = state.sessionId as string;
    const position = rows.length + 1;
    const plan = CORE_PLAN[position - 1];
    if (!plan) return finishSession();
    const level = nextLevel(closedSections());
    const exposed = await store.exposedSectionIds();
    const pick = pickSection(bank.sections, plan.type, level, exposed);
    if (!pick) {
      stopTimers();
      await store.finish(id, true);
      activeId = null;
      pendingLoss = null;
      saved = {};
      rows = [];
      set({ ...blank(state.mode), phase: "no_inventory" });
      return;
    }
    const minutes = scaledSectionMinutes(plan, pick.questions.length);
    const opened = await store.openSection({
      sessionId: id,
      position,
      sectionId: pick.id,
      sectionType: pick.type,
      level: pick.level,
      minutes,
    });
    rows.push({
      position,
      sectionId: pick.id,
      sectionType: pick.type,
      level: pick.level,
      minutes,
      openedAt: opened.openedAt,
      deadlineAt: opened.deadlineAt,
      closedAt: null,
      closeReason: null,
    });
    await enterSection(rows[rows.length - 1] as SimSectionRow);
  }

  async function closeOpen(position: number) {
    const id = state.sessionId as string;
    stopTicker();
    const reason = await store.closeSection(id, position);
    const row = rows.find((r) => r.position === position);
    if (row && !row.closedAt) {
      row.closedAt = serverTime();
      row.closeReason = reason;
    }
  }

  async function expire(position: number) {
    if (state.phase !== "in_section" || state.position !== position) return;
    if (state.paused) return;
    // The device clock may have jumped: trust the server's time before closing early.
    try {
      await measureOffset();
    } catch {
      // Local time can only prompt a check. It can never close a server deadline.
      startTicker();
      return;
    }
    updateRemaining();
    if (state.remainingMs > 0) {
      startTicker();
      return;
    }
    await closeOpen(position);
    await advance();
  }

  async function finishSession() {
    stopTicker();
    // A readiness run must not finish before the server has its network loss.
    await flushLoss();
    stopNetwork();
    await store.finish(state.sessionId as string, false);
    activeId = null;
    set({
      phase: "finished",
      answers: { ...saved },
      section: null,
      deadlineAt: null,
      remainingMs: 0,
      paused: false,
      report: buildReport(),
    });
  }

  async function init() {
    stopTimers(true);
    rows = [];
    pausedRemainingMs = null;
    saved = {};
    activeId = null;
    pendingLoss = readPendingLoss();
    state = { ...blank(defaultMode) };
    const active = await store.getActive();
    if (active) {
      if (pendingLoss !== active.id) {
        pendingLoss = null;
        writePendingLoss(null);
      }
      loadFull(active);
      if (
        opts.finePointer === false &&
        active.mode === "readiness" &&
        !active.disqualified.includes("device")
      ) {
        await store.disqualify(active.id, "device");
        set({ disqualified: [...state.disqualified, "device"] });
      }
      await reconcile();
      void retryLoss();
      return;
    }
    pendingLoss = null;
    writePendingLoss(null);
    const exposed = await store.exposedSectionIds();
    set({
      phase: hasFreshInventory(bank.sections, exposed)
        ? "preflight"
        : "no_inventory",
    });
  }

  async function reload() {
    const active = await store.getActive();
    if (!active) return init();
    loadFull(active);
    const open = openRow();
    if (open && state.phase === "in_section") {
      set({ deadlineAt: open.deadlineAt });
      updateRemaining();
      if (!state.paused) startTicker();
      else stopTicker();
    }
  }

  async function reconcile() {
    const active = await store.getActive();
    if (!active) {
      if (activeId) await init();
      return;
    }
    loadFull(active);
    const open = openRow();
    if (!open) {
      await advance();
      return;
    }
    try {
      await measureOffset();
    } catch {
      await enterSection(open);
      return;
    }
    if (!state.paused && serverTime().getTime() >= open.deadlineAt.getTime()) {
      if (state.mode === "readiness" && !state.disqualified.includes("pause")) {
        await store.disqualify(active.id, "pause");
        set({ disqualified: [...state.disqualified, "pause"] });
      }
      set({
        phase: "in_section",
        position: open.position,
        section: bankSection(open.sectionId) ?? null,
        deadlineAt: open.deadlineAt,
        error: null,
      });
      await closeOpen(open.position);
      await advance();
      return;
    }
    await enterSection(open);
  }

  // ---- commands -----------------------------------------------------------

  const unsubscribeOnline = online.subscribe(() => syncNetwork(true));

  const session: SimSession = {
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    getState,
    ready: () => queue,

    begin(mode) {
      return enqueue(async () => {
        if (state.phase !== "preflight") return;
        const m = mode ?? state.mode;
        set({ mode: m });
        const started = await store.start({
          mode: m,
          profileId: DEFAULT_PROFILE.id,
          profileVersion: DEFAULT_PROFILE.version,
          bankVersion: bank.version,
          algorithm: ALGORITHM,
        });
        activeId = started.id;
        set({ sessionId: started.id });
        syncNetwork();
        await openNext();
      });
    },

    answer(questionId, choice) {
      const section = state.section;
      if (
        state.phase !== "in_section" ||
        state.paused ||
        !section ||
        !Number.isInteger(choice) ||
        choice < 0 ||
        choice > 3
      ) {
        return Promise.resolve();
      }
      const q = section.questions.find((x) => x.id === questionId);
      if (!q) return Promise.resolve();
      const position = state.position;
      return enqueue(() => {
        set({ answers: { ...state.answers, [questionId]: choice } });
        return save(position, questionId, choice, q.answer);
      });
    },

    toggleFlag(questionId) {
      const section = state.section;
      if (state.phase !== "in_section" || state.paused || !section)
        return Promise.resolve();
      if (!section.questions.some((x) => x.id === questionId))
        return Promise.resolve();
      const position = state.position;
      return enqueue(async () => {
        if (state.phase !== "in_section" || state.position !== position) return;
        const flagged = !state.flagged[questionId];
        set({
          flagged: { ...state.flagged, [questionId]: flagged },
        });
        try {
          await store.saveAnswer({
            sessionId: state.sessionId as string,
            position,
            questionId,
            choice: null,
            outcome: null,
            flagged,
          });
        } catch (e) {
          set({ flagged: { ...state.flagged, [questionId]: !flagged } });
          if (e instanceof StoreError && e.code === "section_closed") {
            await expire(position);
            return;
          }
          set({ error: codeOf(e) });
        }
      });
    },

    moveOn() {
      return enqueue(async () => {
        const section = state.section;
        if (state.phase !== "in_section" || state.paused || !section) return;
        if (
          !canMoveOn(
            section.questions.map((q) => q.id),
            state.answers,
          )
        )
          return;
        const position = state.position;
        await closeOpen(position);
        await advance();
      });
    },

    pause() {
      return enqueue(async () => {
        if (state.phase !== "in_section" || state.paused) return;
        stopTicker();
        await store.pause(state.sessionId as string);
        await reload();
      });
    },

    resume() {
      return enqueue(async () => {
        if (state.phase !== "in_section" || !state.paused) return;
        await store.resume(state.sessionId as string);
        await measureOffset();
        await reload();
        if (state.phase === "in_section" && state.remainingMs <= 0)
          await expire(state.position);
      });
    },

    disqualify(reason) {
      return enqueue(async () => {
        if (state.phase !== "in_section") return;
        if (state.disqualified.includes(reason)) return;
        await store.disqualify(state.sessionId as string, reason);
        set({ disqualified: [...state.disqualified, reason] });
      });
    },

    reconcile() {
      return enqueue(reconcile);
    },

    abandon() {
      return enqueue(async () => {
        stopTimers();
        if (activeId) {
          const id = activeId;
          activeId = null;
          try {
            await store.finish(id, true);
          } catch (e) {
            if (!(e instanceof StoreError && e.code === "not_active")) throw e;
          }
        }
        await init();
      });
    },

    close() {
      closed = true;
      stopTimers(
        !!activeId && state.mode === "readiness" && !online.isOnline(),
      );
      unsubscribeOnline();
      listeners.clear();
    },
  };

  async function save(
    position: number,
    questionId: string,
    choice: number | null,
    answer: number,
  ) {
    // Drop the optimistic local choice if the server did not take it.
    const revert = () => {
      if (choice === null || state.answers[questionId] !== choice) return;
      const answers = { ...state.answers };
      if (questionId in saved) answers[questionId] = saved[questionId] ?? null;
      else delete answers[questionId];
      set({ answers });
    };
    if (state.phase !== "in_section" || state.position !== position) {
      revert();
      return;
    }
    const outcome: SimOutcome | null =
      choice === null ? null : choice === answer ? "correct" : "incorrect";
    try {
      await store.saveAnswer({
        sessionId: state.sessionId as string,
        position,
        questionId,
        choice,
        outcome,
        flagged: state.flagged[questionId] === true,
      });
      saved[questionId] = choice;
      if (state.error) set({ error: null });
      if (pendingLoss) {
        try {
          await flushLoss();
        } catch {
          // Kept pending; retried later.
        }
      }
    } catch (e) {
      revert();
      if (e instanceof StoreError && e.code === "section_closed") {
        await expire(position);
        return;
      }
      set({ error: codeOf(e) });
    }
  }

  void enqueue(init);
  return session;
}
