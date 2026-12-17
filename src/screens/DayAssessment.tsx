import { useEffect, useRef, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { Exercise } from "../content/exercise";
import { StoreError, type LearningStore, type StoredPlan } from "../data/learningStore";
import { GameShell, type GameResult } from "../games/GameShell.tsx";
import { attemptSeed } from "../games/shuffle.ts";
import { t } from "../i18n/index.ts";
import { recordAnswer, finishTask } from "../learning/attempt.ts";
import {
  PAGE_ID,
  readSession,
  removeStaleSessions,
  sessionKey,
  updateSession,
  type AssessmentScope,
  type AssessmentSession,
} from "../learning/assessmentSession.ts";
import { ASSESSMENT_TASK_ID, buildDayAssessment } from "../learning/dayAssessment.ts";
import { exerciseTexts, listShown } from "../learning/shownSentences.ts";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  /** Older packs (the sample pack) for words planned before the current pack existed. */
  fallbackPacks?: SamplePack[];
  scope?: AssessmentScope;
  onDone(): void;
  /** Temporary (until the daily report, S10-T4): start the next learning day. */
  onNextDay?(): Promise<void>;
};

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "early" }
  | { status: "error" }
  | { status: "ready"; plan: StoredPlan; session: AssessmentSession | null; unlocked: boolean };

const NO_FALLBACK: SamplePack[] = [];

function isDone(s: AssessmentSession, id: string): boolean {
  return s.results[id] !== undefined || s.elsewhere.includes(id);
}

function firstOpen(s: AssessmentSession, from: number): number {
  let i = from;
  while (i < s.order.length && isDone(s, s.order[i] ?? "")) i++;
  return i;
}

function allDone(s: AssessmentSession): boolean {
  return s.order.every((id) => isDone(s, id));
}

export function assessmentIdFor(planId: string): string {
  return `day:${planId}`;
}

export function DayAssessment({ store, pack, fallbackPacks = NO_FALLBACK, scope = "account", onDone, onNextDay }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [index, setIndex] = useState(0);
  const [fin, setFin] = useState<"idle" | "busy" | "error" | "done">("idle");
  const [nextBusy, setNextBusy] = useState(false);
  const [nextError, setNextError] = useState(false);
  const keyRef = useRef("");
  const latest = useRef<AssessmentSession | null>(null);
  const alive = useRef(true);
  const finalizing = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const packs = [pack, ...fallbackPacks];

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    (async () => {
      const plan = await store.getCurrentPlan();
      if (!plan || !plan.tasks.some((x) => x.taskId === ASSESSMENT_TASK_ID)) return { status: "missing" } as const;
      // The assessment is always last: while any study task of the day is pending (e.g. a
      // direct #assessment link), build nothing and never finish the day.
      if (plan.assessedAt === null && plan.tasks.some((x) => x.kind !== "day_assessment" && x.status === "pending")) {
        return { status: "early" } as const;
      }
      // Keyed by the learning day's own date, never today's: it resumes after midnight too.
      const assessmentId = assessmentIdFor(plan.id);
      const key = sessionKey(scope, assessmentId, plan.localDay);
      keyRef.current = key;
      removeStaleSessions(scope, assessmentId, plan.localDay);
      const [attempts, seen, unlocks] = await Promise.all([
        store.listPlanAttempts(plan.id),
        store.listSeenFamilies(),
        store.listUnlocks(),
      ]);
      const first = attempts.reduce<number | null>(
        (m, a) => (m === null || a.submittedAt.getTime() < m ? a.submittedAt.getTime() : m),
        null,
      );
      const unlocked = first !== null && unlocks.some((u) => u.unlockedAt.getTime() >= first);
      const cur = readSession(key);
      const usable = cur !== null && cur.exercises !== undefined && (scope !== "demo" || cur.page === PAGE_ID);
      if (!usable && plan.assessedAt !== null) return { status: "ready", plan, session: null, unlocked } as const;

      const s = updateSession(key, (existing) => {
        if (existing !== null && existing.exercises !== undefined && (scope !== "demo" || existing.page === PAGE_ID)) {
          return existing;
        }
        const allExercises = packs.flatMap((p) => p.exercises);
        const byId = new Map(allExercises.map((e) => [e.id, e]));
        const own = attempts.filter((a) => !a.taskSlotId.startsWith(`${plan.id}:${ASSESSMENT_TASK_ID}|`));
        const shown = [
          ...listShown(plan.id),
          ...own.flatMap((a) => {
            const ex = byId.get(a.itemId);
            return ex ? exerciseTexts(ex) : [];
          }),
        ];
        const senses = packs.flatMap((p) => p.senses);
        const items = buildDayAssessment({
          planId: plan.id,
          taskIds: [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId),
          senses: senses.filter((x, i) => senses.findIndex((y) => y.id === x.id) === i),
          exercises: allExercises,
          seen,
          shown,
          shownItemIds: own.map((a) => a.itemId),
        });
        return {
          v: 1,
          scope,
          assessmentId,
          day: plan.localDay,
          page: PAGE_ID,
          order: items.map((e) => e.id),
          index: 0,
          operationIds: {},
          results: {},
          pending: {},
          elsewhere: [],
          finished: items.length === 0,
          exercises: items,
        } satisfies AssessmentSession;
      });
      const i = firstOpen(s, 0);
      const next = updateSession(key, (c) => ({ ...(c ?? s), index: i, finished: (c ?? s).finished || allDone(c ?? s) }));
      return { status: "ready", plan, session: next, unlocked } as const;
    })().then(
      (l) => {
        if (cancelled) return;
        if (l.status === "ready") {
          latest.current = l.session;
          setSession(l.session);
          setIndex(l.session?.index ?? 0);
          setFin(l.plan.assessedAt !== null ? "done" : "idle");
          finalizing.current = false;
        }
        setLoad(l);
      },
      () => {
        if (!cancelled) setLoad({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, scope, attempt]);

  function mutate(fn: (s: AssessmentSession) => AssessmentSession): AssessmentSession {
    if (!alive.current) return fn(latest.current as AssessmentSession);
    const next = updateSession(keyRef.current, (cur) => fn(cur ?? (latest.current as AssessmentSession)));
    latest.current = next;
    setSession(next);
    return next;
  }

  const planId = load.status === "ready" ? load.plan.id : "";
  async function finalize() {
    if (finalizing.current || planId === "") return;
    finalizing.current = true;
    setFin("busy");
    try {
      await finishTask(store, planId, ASSESSMENT_TASK_ID);
      await store.markDayAssessed(planId);
      if (alive.current) setFin("done");
    } catch {
      finalizing.current = false;
      if (alive.current) setFin("error");
    }
  }

  const finished = session?.finished === true;
  useEffect(() => {
    if (load.status === "ready" && finished && fin === "idle") void finalize();
  }, [load.status, finished, fin]);

  if (load.status === "loading") return <p role="status">{t("assessment.loading")}</p>;
  if (load.status === "missing") return <p role="alert">{t("assessment.missing")}</p>;
  if (load.status === "early") {
    return (
      <div role="alert">
        <p>{t("assessment.early")}</p>
        <button type="button" onClick={onDone}>
          {t("assessment.backToday")}
        </button>
      </div>
    );
  }
  if (load.status === "error") {
    return (
      <div role="alert">
        <p>{t("assessment.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("assessment.retry")}
        </button>
      </div>
    );
  }

  if (session === null || session.finished) {
    if (fin === "error") {
      return (
        <div role="alert">
          <p>{t("assessment.error")}</p>
          <button type="button" onClick={() => void finalize()}>
            {t("assessment.retry")}
          </button>
        </div>
      );
    }
    if (fin !== "done") return <p role="status">{t("assessment.finishing")}</p>;
    const results = session ? Object.values(session.results) : [];
    const correct = results.filter((r) => r.outcome === "correct").length;
    return (
      <section>
        <h2>{t("assessment.title")}</h2>
        <p role="status">{t("assessment.complete")}</p>
        {session !== null && (
          <p>
            {t("assessment.score")} {correct} {t("assessment.of")} {results.length}
          </p>
        )}
        {session !== null && session.elsewhere.length > 0 && <p role="note">{t("assessment.elsewhere")}</p>}
        {load.unlocked && <p role="status">{t("play.unlocked")}</p>}
        {onNextDay && (
          <button
            type="button"
            disabled={nextBusy}
            onClick={() => {
              setNextBusy(true);
              setNextError(false);
              onNextDay().then(
                () => setNextBusy(false),
                () => {
                  setNextBusy(false);
                  setNextError(true);
                },
              );
            }}
          >
            {t("today.nextDay")}
          </button>
        )}
        {nextError && <p role="alert">{t("assessment.error")}</p>}
        <button type="button" onClick={onDone}>
          {t("assessment.backToday")}
        </button>
      </section>
    );
  }

  const byId = new Map<string, Exercise>((session.exercises ?? []).map((e) => [e.id, e]));
  const glosses = new Map(packs.flatMap((p) => p.senses).map((s) => [s.id, s.gloss]));
  const exercise = byId.get(session.order[index] ?? "");
  if (exercise === undefined) return <p role="alert">{t("assessment.missing")}</p>;
  const ex = exercise;

  function advance(): void {
    const s = latest.current;
    if (!s) return;
    const next = firstOpen(s, index + 1);
    mutate((cur) => ({ ...cur, index: next, finished: cur.finished || (next >= cur.order.length && allDone(cur)) }));
    setIndex(next);
  }

  async function onResult(r: GameResult) {
    const known = latest.current?.operationIds[ex.id];
    const operationId = known ?? crypto.randomUUID();
    mutate((s) => ({
      ...s,
      operationIds: { ...s.operationIds, [ex.id]: s.operationIds[ex.id] ?? operationId },
      pending: {
        ...s.pending,
        [ex.id]: { response: r.response, outcome: r.outcome, confidence: r.confidence, aided: r.aided },
      },
    }));
    const opId = latest.current?.operationIds[ex.id] ?? operationId;
    try {
      await recordAnswer(store, {
        taskId: `${planId}:${ASSESSMENT_TASK_ID}`,
        attemptOrdinal: 1,
        exercise: ex,
        // Practice: the assessment never replaces the delayed checks.
        phase: "practice",
        response: r.response,
        confidence: r.confidence,
        aided: r.aided,
        operationId: opId,
      });
    } catch (e) {
      if (e instanceof StoreError && e.code === "already_answered") {
        let own = false;
        let next = index;
        mutate((cur) => {
          const pending = { ...cur.pending };
          delete pending[ex.id];
          if (cur.results[ex.id] !== undefined) {
            own = true;
            return { ...cur, pending };
          }
          const elsewhere = cur.elsewhere.includes(ex.id) ? cur.elsewhere : [...cur.elsewhere, ex.id];
          const marked = { ...cur, pending, elsewhere };
          next = firstOpen(marked, index + 1);
          return { ...marked, index: next, finished: cur.finished || (next >= cur.order.length && allDone(marked)) };
        });
        if (own) return;
        setIndex(next);
        return new Promise<void>(() => {});
      }
      throw e;
    }
    mutate((s) => {
      const pending = { ...s.pending };
      delete pending[ex.id];
      return {
        ...s,
        pending,
        results: {
          ...s.results,
          [ex.id]: { skill: ex.skill, outcome: r.outcome, confidence: r.confidence, aided: r.aided },
        },
      };
    });
  }

  return (
    <div>
      <h1>{t("assessment.title")}</h1>
      {session.elsewhere.length > 0 && <p role="note">{t("assessment.elsewhere")}</p>}
      <GameShell
        key={ex.id}
        exercise={ex}
        askConfidence
        glossFor={(id) => glosses.get(id) ?? ""}
        shuffleSeed={attemptSeed(`${planId}:${ASSESSMENT_TASK_ID}`, ex.id, 1, session.day)}
        explanations={null}
        onResult={onResult}
        onFinish={advance}
        onExit={onDone}
        resume={session.pending[ex.id]}
      />
    </div>
  );
}

export default DayAssessment;
