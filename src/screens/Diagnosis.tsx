import "../styles/screens.css";
import { useEffect, useRef, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { Exercise } from "../content/exercise";
import { localDay } from "../core/time.ts";
import { StoreError, type LearningStore } from "../data/learningStore";
import { GameShell, type GameResult } from "../games/GameShell.tsx";
import { t } from "../i18n/index.ts";
import {
  PAGE_ID,
  removeStaleSessions,
  sessionKey,
  updateSession,
  type AssessmentScope,
  type AssessmentSession,
} from "../learning/assessmentSession.ts";
import { attemptSeed } from "../games/shuffle.ts";
import { recordAnswer } from "../learning/attempt.ts";
import {
  DIAGNOSIS_SKILLS,
  diagnosisItems,
  summarizeDiagnosis,
} from "../learning/diagnosis.ts";

const ASSESSMENT_ID = "diagnosis";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  scope?: AssessmentScope;
  onDone(): void;
};

function openSession(
  cur: AssessmentSession | null,
  scope: AssessmentScope,
  day: string,
  pack: SamplePack,
): AssessmentSession {
  const picked = diagnosisItems(pack.exercises);
  const usable = cur !== null && (scope !== "demo" || cur.page === PAGE_ID);
  if (!usable) {
    return {
      v: 1,
      scope,
      assessmentId: ASSESSMENT_ID,
      day,
      page: PAGE_ID,
      order: picked.map((e) => e.id),
      index: 0,
      operationIds: {},
      results: {},
      pending: {},
      elsewhere: [],
      finished: false,
    };
  }
  // The saved order wins and is stored whole: ids the current pack lacks (for example the
  // England items while a refresh first mounts with the Switzerland-only pack) stay in the
  // stored order and are only skipped in this view.
  const byId = new Map(pack.exercises.map((e) => [e.id, e]));
  const order = [...cur.order];
  const families = new Set(order.filter((id) => byId.has(id)).map((id) => byId.get(id)?.familyId));
  for (const e of picked) {
    if (order.includes(e.id) || families.has(e.familyId)) continue;
    if (cur.results[e.id] !== undefined || cur.elsewhere.includes(e.id)) continue;
    order.push(e.id);
    families.add(e.familyId);
  }
  return { ...cur, order };
}

function isDone(s: AssessmentSession, id: string): boolean {
  return s.results[id] !== undefined || s.elsewhere.includes(id);
}

/** The first question at or after `from` that is unanswered and in the current pack. */
function firstOpen(s: AssessmentSession, from: number, inPack: (id: string) => boolean): number {
  let i = from;
  while (i < s.order.length) {
    const id = s.order[i] ?? "";
    if (!isDone(s, id) && inPack(id)) break;
    i++;
  }
  return i;
}

/** Every question of the stored order is answered, including ids the current pack lacks. */
function allDone(s: AssessmentSession): boolean {
  return s.order.length > 0 && s.order.every((id) => isDone(s, id));
}

export function Diagnosis({ store, pack, scope = "account", onDone }: Props) {
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [index, setIndex] = useState(0);
  const keyRef = useRef("");
  const latest = useRef<AssessmentSession | null>(null);
  const alive = useRef(true);

  // After unmount (sign-out, navigation) late save replies must not write the session back.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let day: string;
      try {
        day = localDay(await store.serverNow());
      } catch {
        day = localDay(new Date());
      }
      if (cancelled) return;
      const key = sessionKey(scope, ASSESSMENT_ID, day);
      keyRef.current = key;
      removeStaleSessions(scope, ASSESSMENT_ID, day);
      const s = updateSession(key, (cur) => {
        const opened = openSession(cur, scope, day, pack);
        const ids = new Set(pack.exercises.map((e) => e.id));
        const i = firstOpen(opened, 0, (id) => ids.has(id));
        return { ...opened, index: i, finished: opened.finished || allDone(opened) };
      });
      latest.current = s;
      setSession(s);
      setIndex(s.index);
    })();
    return () => {
      cancelled = true;
    };
  }, [store, pack, scope]);

  function mutate(fn: (s: AssessmentSession) => AssessmentSession): AssessmentSession {
    if (!alive.current) return fn(latest.current as AssessmentSession);
    const next = updateSession(keyRef.current, (cur) => fn(cur ?? (latest.current as AssessmentSession)));
    latest.current = next;
    setSession(next);
    return next;
  }

  if (session === null) return null;

  const byId = new Map<string, Exercise>(pack.exercises.map((e) => [e.id, e]));
  const glosses = new Map(pack.senses.map((s) => [s.id, s.gloss]));
  const exercise = byId.get(session.order[index] ?? "");
  const inPack = (id: string) => byId.has(id);

  if (session.finished || exercise === undefined) {
    const summary = summarizeDiagnosis(Object.values(session.results));
    return (
      <section>
        <h2>{t("diagnosis.report.title")}</h2>
        <ul>
          {DIAGNOSIS_SKILLS.map((skill) => {
            const s = summary[skill];
            return (
              <li key={skill}>
                <strong>{t(`diagnosis.skill.${skill}`)}</strong>{" "}
                {t("diagnosis.answered")} {s.answered}{" "}
                {s.status === "measured"
                  ? `${t("diagnosis.known")} ${s.knownIndependently} ${t("diagnosis.of")} ${s.answered}`
                  : t("diagnosis.not_measured")}
              </li>
            );
          })}
        </ul>
        {session.elsewhere.length > 0 && <p role="note">{t("diagnosis.elsewhere")}</p>}
        <button type="button" onClick={onDone}>
          {t("diagnosis.finish")}
        </button>
      </section>
    );
  }

  const ex = exercise;

  function finish(): void {
    mutate((s) => ({ ...s, finished: true }));
  }

  function advance(): void {
    const s = latest.current;
    if (!s) return;
    const next = firstOpen(s, index + 1, inPack);
    // Reaching the end of this view finishes the session only when no saved question is
    // still open (one may be missing from a pack that has not finished loading).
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
    const saved = (s: AssessmentSession): AssessmentSession => {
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
    };
    try {
      await recordAnswer(store, {
        taskId: "diagnosis",
        attemptOrdinal: 1,
        exercise: ex,
        phase: "practice",
        response: r.response,
        confidence: r.confidence,
        aided: r.aided,
        operationId: opId,
      });
    } catch (e) {
      if (e instanceof StoreError && e.code === "already_answered") {
        // Decide from the latest stored session: a question this session saved counts as
        // saved; otherwise it was answered in another tab or device, so skip it, do not count.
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
          next = firstOpen(marked, index + 1, inPack);
          return { ...marked, index: next, finished: cur.finished || (next >= cur.order.length && allDone(marked)) };
        });
        if (own) return;
        setIndex(next);
        return new Promise<void>(() => {});
      }
      throw e;
    }
    mutate(saved);
  }

  return (
    <div>
      <h1>{t("diagnosis.title")}</h1>
      {session.elsewhere.length > 0 && <p role="note">{t("diagnosis.elsewhere")}</p>}
      <GameShell
        key={ex.id}
        exercise={ex}
        askConfidence
        glossFor={(id) => glosses.get(id) ?? ""}
        shuffleSeed={attemptSeed("diagnosis", ex.id, 1, session.day)}
        explanations={pack.explanations[ex.id] ?? null}
        eyebrow={t(`journal.country.${pack.countryId}`)}
        progress={`${index + 1} ${t("diagnosis.of")} ${session.order.length}`}
        onResult={onResult}
        onFinish={advance}
        onExit={finish}
        resume={session.pending[ex.id]}
      />
    </div>
  );
}
