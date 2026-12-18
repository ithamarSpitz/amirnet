import { useEffect, useState } from "react";
import {
  StoreError,
  type LearningStore,
  type StoredPlan,
} from "../data/learningStore.ts";
import { planCurrent, type Playable, type SenseOf, type ShowsWord } from "../learning/planToday.ts";
import type { LemmaOf } from "../learning/spellingPractice.ts";
import { sensesShownBy } from "../learning/taskExercises.ts";
import { loadCountryPack } from "../content/countryPack.ts";
import { ROUTE } from "../content/route.ts";
import { loadSamplePack, type SamplePack } from "../content/samplePack.ts";
import { routeToHash } from "../app/router.ts";
import { t } from "../i18n/index.ts";

type Props = {
  store: LearningStore;
  senseIds: string[];
  /** Whether a task can be played with the content shown now (see planCurrent). */
  playable?: Playable;
  /**
   * Which senses a task shows, so same-day recalls are placed away from their word.
   * Defaults to the content the app can show (see contentShows).
   */
  shows?: ShowsWord;
  fatigue: string | null;
  onFatigue(id: string): void;
};

const FATIGUE = [
  { id: "alert", key: "today.fatigue.alert" },
  { id: "normal", key: "today.fatigue.normal" },
  { id: "tired", key: "today.fatigue.tired" },
  { id: "veryTired", key: "today.fatigue.veryTired" },
] as const;

let contentShowsCache: ShowsWord | null = null;
let contentLemmasCache: LemmaOf | null = null;
let contentSensesCache: SenseOf | null = null;

/** Lemma by sense id over every pack the app can show (spelling tasks need the words). */
export function contentLemmas(): LemmaOf {
  if (contentLemmasCache) return contentLemmasCache;
  const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const packs: SamplePack[] = [loadSamplePack()];
  for (const id of ROUTE) {
    const loaded = loadCountryPack(id, { includePending });
    if (loaded) packs.push(loaded);
  }
  const lemmas = new Map(packs.flatMap((p) => p.senses).map((s) => [s.id, s.lemma]));
  contentLemmasCache = (id) => lemmas.get(id);
  return contentLemmasCache;
}

/** Sense data (with example and gloss) by id over every pack the app can show (games). */
export function contentSenses(): SenseOf {
  if (contentSensesCache) return contentSensesCache;
  const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const packs: SamplePack[] = [loadSamplePack()];
  for (const id of ROUTE) {
    const loaded = loadCountryPack(id, { includePending });
    if (loaded) packs.push(loaded);
  }
  const senses = new Map(packs.flatMap((p) => p.senses).map((s) => [s.id, s]));
  contentSensesCache = (id) => senses.get(id);
  return contentSensesCache;
}

/**
 * The default exposure lookup for the plan (DEC-35 item 04): every pack the app can show,
 * read the same way as the shell (the sample pack and each country pack). A sense's
 * exercises live in its own pack, so each pack is read on its own and the results joined;
 * lemmas are matched across all packs. Reading more packs than are open only makes the
 * recall placement more cautious.
 */
export function contentShows(): ShowsWord {
  if (contentShowsCache) return contentShowsCache;
  const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const packs: SamplePack[] = [loadSamplePack()];
  for (const id of ROUTE) {
    const loaded = loadCountryPack(id, { includePending });
    if (loaded) packs.push(loaded);
  }
  const senses = packs.flatMap((p) => p.senses);
  const memo = new Map<string, string[]>();
  const shows: ShowsWord = (taskId) => {
    let result = memo.get(taskId);
    if (!result) {
      const all = new Set<string>();
      for (const p of packs) for (const id of sensesShownBy(taskId, p.exercises, senses)) all.add(id);
      result = [...all];
      memo.set(taskId, result);
    }
    return result;
  };
  contentShowsCache = shows;
  return shows;
}

type Load =
  | { status: "loading" }
  | { status: "ready"; plan: StoredPlan }
  | { status: "error"; offline: boolean };

export function Today({ store, senseIds, playable, shows, fatigue, onFatigue }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    if (fatigue === null) return;
    let cancelled = false;
    setLoad({ status: "loading" });
    planCurrent(store, senseIds, playable, shows ?? contentShows(), contentLemmas(), contentSenses())
      .then(async (plan) => {
        // A finished day with no study work has nothing to assess: it counts as assessed.
        const done = plan.tasks.length > 0 && plan.tasks.every((x) => x.status === "done");
        if (done && plan.assessedAt === null && !plan.tasks.some((x) => x.kind === "day_assessment")) {
          await store.markDayAssessed(plan.id);
          return (await store.getCurrentPlan()) ?? plan;
        }
        return plan;
      })
      .then(
      (plan) => {
        if (!cancelled) setLoad({ status: "ready", plan });
      },
      (err: unknown) => {
        if (cancelled) return;
        setLoad({
          status: "error",
          offline: err instanceof StoreError && err.code === "offline",
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, fatigue, attempt, senseIds.join("\u0000")]);

  if (fatigue === null) {
    return (
      <section>
        <h1>{t("today.title")}</h1>
        <p>{t("today.fatigue.question")}</p>
        {FATIGUE.map((f) => (
          <button key={f.id} type="button" onClick={() => onFatigue(f.id)}>
            {t(f.key)}
          </button>
        ))}
      </section>
    );
  }

  const chosen = FATIGUE.find((f) => f.id === fatigue);
  return (
    <section>
      <h1>{t("today.title")}</h1>
      {chosen && (
        <p>
          {t("today.fatigue.shown")} {t(chosen.key)}
        </p>
      )}
      <PlanView
        load={load}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    </section>
  );
}

function PlanView({
  load,
  onRetry,
}: {
  load: Load;
  onRetry(): void;
}) {
  if (load.status === "loading")
    return <p role="status">{t("today.loading")}</p>;
  if (load.status === "error") {
    return (
      <div>
        <p role="alert">{t(load.offline ? "today.offline" : "today.error")}</p>
        <button type="button" onClick={onRetry}>
          {t("today.retry")}
        </button>
      </div>
    );
  }
  const tasks = [...load.plan.tasks].sort((a, b) => a.position - b.position);
  if (tasks.length === 0) return <p>{t("today.empty")}</p>;
  const pending = tasks.filter((x) => x.status === "pending");
  const remaining = pending.reduce((sum, x) => sum + x.minutes, 0);
  const next = pending[0];
  // The assessment is finished only when its task is done and the day is marked assessed.
  const assessmentOpen =
    tasks.some((x) => x.kind === "day_assessment") && (next?.kind === "day_assessment" || (!next && load.plan.assessedAt === null));
  return (
    <div>
      <h2>
        {t("today.day")} {load.plan.seq}
      </h2>
      <p>{t("today.plan.explain")}</p>
      <ol>
        {tasks.map((x) => (
          <li key={x.taskId}>
            {t(`today.kind.${x.kind}`)} · {x.minutes} {t("today.minutes")}
            {x.status === "done" && <> · {t("today.done")}</>}
          </li>
        ))}
      </ol>
      {assessmentOpen ? (
        <>
          <p>
            {t("today.remaining")} {remaining}
          </p>
          <a href={routeToHash({ name: "assessment" })}>{t("today.assessment.start")}</a>
        </>
      ) : next ? (
        <>
          <p>
            {t("today.remaining")} {remaining}
          </p>
          <a href={routeToHash({ name: "play", taskId: next.taskId })}>
            {t("today.start")}
          </a>
        </>
      ) : (
        <>
          <p role="status">{t("today.complete")}</p>
          <a href={routeToHash({ name: "report", seq: null })}>{t("today.report")}</a>
        </>
      )}
    </div>
  );
}

export default Today;
