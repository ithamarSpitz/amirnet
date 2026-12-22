import { withoutRuleEvidence } from "../learning/grammarTasks.ts";
import "../styles/screens.css";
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
import { buildDailyReport } from "../learning/dailyReport.ts";
import {
  buildPracticeRound,
  highestRound,
  practiceAssessmentId,
  practiceSlotTask,
} from "../learning/practiceAgain.ts";
import { loadSpellingAnalysis, makeSpellingNote, type PatternStatus } from "../learning/spellingPatterns.ts";
import { exerciseTexts, listShown } from "../learning/shownSentences.ts";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  /** Older packs (the sample pack) for words planned before the current pack existed. */
  fallbackPacks?: SamplePack[];
  scope?: AssessmentScope;
  /** "assessment" (default): the end-of-day assessment; "practice": one more practice round. */
  mode?: "assessment" | "practice";
  /** Leaves the screen (Today after the assessment, the report after a practice round). */
  onDone(): void;
  /** Opens the day's report once the assessment is complete; without it a short summary shows. */
  onReport?(): void;
  /** Legacy summary only (no onReport): start the next learning day. */
  onNextDay?(): Promise<void>;
};

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "early" }
  | { status: "error" }
  | { status: "ready"; plan: StoredPlan; session: AssessmentSession | null; unlocked: boolean; round: number };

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

export function DayAssessment({ store, pack, fallbackPacks = NO_FALLBACK, scope = "account", mode = "assessment", onDone, onReport, onNextDay }: Props) {
  const practice = mode === "practice";
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [index, setIndex] = useState(0);
  const [fin, setFin] = useState<"idle" | "busy" | "error" | "done">("idle");
  const [nextBusy, setNextBusy] = useState(false);
  const [nextError, setNextError] = useState(false);
  const [patterns, setPatterns] = useState<PatternStatus[] | null>(null);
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
      // A practice round needs a finished assessment; it never changes the day itself.
      if (practice && plan.assessedAt === null) return { status: "early" } as const;
      // The assessment is always last: while any study task of the day is pending (e.g. a
      // direct #assessment link), build nothing and never finish the day.
      if (!practice && plan.assessedAt === null && plan.tasks.some((x) => x.kind !== "day_assessment" && x.status === "pending")) {
        return { status: "early" } as const;
      }
      // Keyed by the learning day's own date, never today's: it resumes after midnight too.
      const [attempts, seen, unlocks] = await Promise.all([
        store.listPlanAttempts(plan.id),
        store.listSeenFamilies(),
        store.listUnlocks(),
      ]);
      const usableSession = (k: string): AssessmentSession | null => {
        const c = readSession(k);
        return c !== null && c.exercises !== undefined && (scope !== "demo" || c.page === PAGE_ID) ? c : null;
      };
      // A practice round resumes after a refresh: the open round (one with a stored,
      // unfinished session) wins over starting the next one.
      let round = 0;
      if (practice) {
        const top = highestRound(plan.id, attempts);
        round = top + 1;
        for (const c of top === 0 ? [1] : [top + 1, top]) {
          const open = usableSession(sessionKey(scope, practiceAssessmentId(plan.id, c), plan.localDay));
          if (open !== null && !open.finished) {
            round = c;
            break;
          }
        }
      }
      const assessmentId = practice ? practiceAssessmentId(plan.id, round) : assessmentIdFor(plan.id);
      const key = sessionKey(scope, assessmentId, plan.localDay);
      keyRef.current = key;
      removeStaleSessions(scope, assessmentId, plan.localDay);
      const first = attempts.reduce<number | null>(
        (m, a) => (m === null || a.submittedAt.getTime() < m ? a.submittedAt.getTime() : m),
        null,
      );
      const unlocked = first !== null && unlocks.some((u) => u.unlockedAt.getTime() >= first);
      const cur = readSession(key);
      const usable = cur !== null && cur.exercises !== undefined && (scope !== "demo" || cur.page === PAGE_ID);
      if (!practice && !usable && plan.assessedAt !== null) {
        return { status: "ready", plan, session: null, unlocked, round } as const;
      }
      // A finished practice round is replaced by a new one only when it has no answers left.
      const reuse = usable && !(practice && cur.finished);
      const events = practice ? withoutRuleEvidence(await store.listEvidenceEvents()) : [];
      const now = practice ? await store.serverNow() : new Date(0);

      const s = updateSession(key, (existing) => {
        if (reuse && existing !== null) return existing;
        const allExercises = packs.flatMap((p) => p.exercises);
        const byId = new Map(allExercises.map((e) => [e.id, e]));
        if (practice) {
          const taskIds = [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId);
          const skills = new Map(allExercises.map((e) => [e.id, e.skill as string]));
          const report = buildDailyReport({
            planId: plan.id,
            taskIds,
            attempts,
            events,
            now,
            skillOf: (id) => skills.get(id) ?? (id.startsWith("gen:") ? "vocabulary" : null),
          });
          // Everything shown today: the day's own record, answered batch exercises, and the
          // questions of the assessment and of earlier rounds.
          const earlier = [assessmentIdFor(plan.id), ...Array.from({ length: round - 1 }, (_, i) => practiceAssessmentId(plan.id, i + 1))]
            .flatMap((id) => readSession(sessionKey(scope, id, plan.localDay))?.exercises ?? [])
            .flatMap(exerciseTexts);
          const shown = [
            ...listShown(plan.id),
            ...attempts.flatMap((a) => {
              const ex = byId.get(a.itemId);
              return ex ? exerciseTexts(ex) : [];
            }),
            ...earlier,
          ];
          const senses = packs.flatMap((p) => p.senses);
          const items = buildPracticeRound({
            report,
            senses: senses.filter((x, i) => senses.findIndex((y) => y.id === x.id) === i),
            exercises: allExercises,
            seen,
            usedItemIds: attempts.map((a) => a.itemId),
            shown,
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
        }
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
      return { status: "ready", plan, session: next, unlocked, round } as const;
    })().then(
      (l) => {
        if (cancelled) return;
        if (l.status === "ready") {
          latest.current = l.session;
          setSession(l.session);
          setIndex(l.session?.index ?? 0);
          setFin(l.plan.assessedAt !== null || practice ? "done" : "idle");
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
  }, [store, pack, fallbackPacks, scope, attempt, practice]);

  // Spelling notes load after the assessment is shown; any failure leaves it without notes.
  const readyId = load.status === "ready" ? load.plan.id : "";
  useEffect(() => {
    if (readyId === "") return;
    let cancelled = false;
    const lemmas = new Map([pack, ...fallbackPacks].flatMap((p) => p.senses).map((s) => [s.id, s.lemma]));
    loadSpellingAnalysis(store, (id) => lemmas.get(id)).then(
      (p) => {
        if (!cancelled) setPatterns(p);
      },
      () => {
        if (!cancelled) setPatterns(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, readyId]);

  function mutate(fn: (s: AssessmentSession) => AssessmentSession): AssessmentSession {
    if (!alive.current) return fn(latest.current as AssessmentSession);
    const next = updateSession(keyRef.current, (cur) => fn(cur ?? (latest.current as AssessmentSession)));
    latest.current = next;
    setSession(next);
    return next;
  }

  const planId = load.status === "ready" ? load.plan.id : "";
  const slotTask = load.status === "ready" && practice ? practiceSlotTask(planId, load.round) : `${planId}:${ASSESSMENT_TASK_ID}`;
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
    if (!practice && load.status === "ready" && finished && fin === "idle") void finalize();
  }, [load.status, finished, fin]);

  // The report takes over from the summary; a finished practice round returns to it too.
  const leaving =
    load.status === "ready" && fin === "done" && (session === null || session.finished) && (practice || !!onReport);
  useEffect(() => {
    if (!leaving) return;
    if (practice) onDone();
    else onReport?.();
  }, [leaving]);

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

  if (leaving) return <p role="status">{t("assessment.finishing")}</p>;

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
        taskId: slotTask,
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
      <h1>{t(practice ? "report.practice.title" : "assessment.title")}</h1>
      {session.elsewhere.length > 0 && <p role="note">{t("assessment.elsewhere")}</p>}
      <GameShell
        key={ex.id}
        exercise={ex}
        askConfidence
        glossFor={(id) => glosses.get(id) ?? ""}
        shuffleSeed={attemptSeed(slotTask, ex.id, 1, session.day)}
        explanations={null}
        eyebrow={t(`journal.country.${pack.countryId}`)}
        progress={`${index + 1} ${t("assessment.of")} ${session.order.length}`}
        spellingNote={makeSpellingNote(patterns)}
        onResult={onResult}
        onFinish={advance}
        onExit={onDone}
        resume={session.pending[ex.id]}
      />
    </div>
  );
}

export default DayAssessment;
