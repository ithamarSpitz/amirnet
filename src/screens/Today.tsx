import { useEffect, useState } from "react";
import {
  StoreError,
  type LearningStore,
  type StoredPlan,
} from "../data/learningStore.ts";
import { planCurrent, type Playable, type SenseOf, type ShowsWord } from "../learning/planToday.ts";
import type { GrammarSource } from "../learning/grammarTasks.ts";
import type { LemmaOf } from "../learning/spellingPractice.ts";
import { isSetTask, sensesShownBy } from "../learning/taskExercises.ts";
import { PRACTICE_SET_SIZE } from "../learning/practiceSet.ts";
import { loadCountryPack } from "../content/countryPack.ts";
import { ROUTE } from "../content/route.ts";
import { loadSamplePack, type SamplePack } from "../content/samplePack.ts";
import { routeToHash } from "../app/router.ts";
import { t } from "../i18n/index.ts";
import { GuidePortrait, HeroIllustration, ProgressRing } from "../app/illustrations.tsx";
import "../styles/today.css";

type Props = {
  store: LearningStore;
  /** The current country (the last open one): named in the journey hero. */
  countryId: string;
  senseIds: string[];
  /** Whether a task can be played with the content shown now (see planCurrent). */
  playable?: Playable;
  /**
   * Which senses a task shows, so same-day recalls are placed away from their word.
   * Defaults to the content the app can show (see contentShows).
   */
  shows?: ShowsWord;
  /** Grammar data for planning (see planCurrent); without it no grammar is planned. */
  grammar?: GrammarSource;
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
let contentItemKindsCache: ((id: string) => "choice" | "match" | "typed" | null) | undefined;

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

/** Exercise kind by item id over every pack the app can show (word-skill statuses). */
export function contentItemKinds(): (id: string) => "choice" | "match" | "typed" | null {
  if (contentItemKindsCache) return contentItemKindsCache;
  const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const packs: SamplePack[] = [loadSamplePack()];
  for (const id of ROUTE) {
    const loaded = loadCountryPack(id, { includePending });
    if (loaded) packs.push(loaded);
  }
  const kinds = new Map(packs.flatMap((p) => p.exercises).map((e) => [e.id, e.kind]));
  contentItemKindsCache = (id) => kinds.get(id) ?? null;
  return contentItemKindsCache;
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
  | { status: "ready"; plan: StoredPlan; answered: number }
  | { status: "error"; offline: boolean };

export function Today({ store, countryId, senseIds, playable, shows, grammar, fatigue, onFatigue }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    if (fatigue === null) return;
    let cancelled = false;
    setLoad({ status: "loading" });
    planCurrent(store, senseIds, playable, shows ?? contentShows(), contentLemmas(), contentSenses(), contentItemKinds(), grammar)
      .then(async (plan) => {
        // A finished day with no study work has nothing to assess: it counts as assessed.
        const done = plan.tasks.length > 0 && plan.tasks.every((x) => x.status === "done");
        if (done && plan.assessedAt === null && !plan.tasks.some((x) => x.kind === "day_assessment")) {
          await store.markDayAssessed(plan.id);
          return (await store.getCurrentPlan()) ?? plan;
        }
        return plan;
      })
      .then(async (plan) => {
        // Answers given in practice sets so far name the current set ("set k").
        const attempts = await store.listPlanAttempts(plan.id);
        const answered = attempts.filter((a) => {
          const task = a.taskSlotId.slice(plan.id.length + 1).split("|")[0] ?? "";
          return a.taskSlotId.startsWith(`${plan.id}:`) && (task === "set" || isSetTask(task));
        }).length;
        return { plan, answered };
      })
      .then(
      ({ plan, answered }) => {
        if (!cancelled) setLoad({ status: "ready", plan, answered });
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

  const chosen = FATIGUE.find((f) => f.id === fatigue);
  const ready = fatigue !== null && load.status === "ready" ? load.plan : null;
  const view = ready && load.status === "ready" ? summarize(ready, load.answered) : null;
  const country = t(`journal.country.${countryId}`);

  return (
    <section className={view && view.tasks.length > 0 ? "today today-ready" : "today"}>
      <Hero country={country} view={view} />
      <div className="today-guide card">
        <GuidePortrait className="today-guide-art" />
        <div className="today-guide-body">
          <h2>{t("today.guide.title")}</h2>
          {chosen ? (
            <p>
              {t("today.fatigue.shown")} {t(chosen.key)}
            </p>
          ) : (
            <>
              <p>{t("today.fatigue.question")}</p>
              <div className="today-fatigue">
                {FATIGUE.map((f) => (
                  <button key={f.id} type="button" onClick={() => onFatigue(f.id)}>
                    {t(f.key)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {fatigue !== null && (
        <PlanView load={load} view={view} onRetry={() => setAttempt((n) => n + 1)} />
      )}
    </section>
  );
}

type Row = { taskId: string; kind: string; status: string; minutes: number; position: number; setNumber?: number };
type Tasks = Row[];
type View = {
  seq: number;
  tasks: Tasks;
  next: Tasks[number] | undefined;
  remaining: number;
  planned: number;
  doneCount: number;
  action: "assessment" | "play" | "report" | "none";
};

/** Learn, check, recall and spelling tasks are shown as completed sets plus the current set. */
function collapseSets(raw: StoredPlan["tasks"], answered: number): Tasks {
  const rows: Tasks = [];
  const setTasks = raw.filter((x) => isSetTask(x.taskId));
  const firstSet = setTasks[0];
  const setMinutes = setTasks.reduce((sum, x) => sum + x.minutes, 0);
  const fullSets = Math.floor(answered / PRACTICE_SET_SIZE);
  const partial = answered % PRACTICE_SET_SIZE;
  const hasPending = setTasks.some((x) => x.status !== "done");
  const doneRows = fullSets + (!hasPending && (partial > 0 || answered === 0) ? 1 : 0);
  // Plan estimates are per task, not per generated question. Until every set task is
  // done, keep the whole estimate on the current set instead of pretending to split it.
  const completedMinutes = hasPending ? 0 : setMinutes;
  const doneMinuteBase = doneRows === 0 ? 0 : Math.floor(completedMinutes / doneRows);
  const doneMinuteRemainder = doneRows === 0 ? 0 : completedMinutes % doneRows;
  let insertedSets = false;
  for (const x of raw) {
    if (!isSetTask(x.taskId)) {
      rows.push(x);
      continue;
    }
    if (!insertedSets && firstSet) {
      insertedSets = true;
      for (let i = 0; i < doneRows; i++) {
        rows.push({
          taskId: `set:${i + 1}`,
          kind: "practice_set",
          status: "done",
          minutes: doneMinuteBase + (i < doneMinuteRemainder ? 1 : 0),
          position: firstSet.position,
          setNumber: i + 1,
        });
      }
      if (hasPending) rows.push({
        taskId: "set",
        kind: "practice_set",
        status: "pending",
        minutes: setMinutes,
        position: firstSet.position,
        setNumber: fullSets + 1,
      });
    }
  }
  return rows;
}

function summarize(plan: StoredPlan, answered: number): View {
  const raw = [...plan.tasks].sort((a, b) => a.position - b.position);
  const tasks = collapseSets(raw, answered);
  const pending = tasks.filter((x) => x.status === "pending");
  const next = pending[0];
  const remaining = pending.reduce((sum, x) => sum + x.minutes, 0);
  const planned = tasks.reduce((sum, x) => sum + x.minutes, 0);
  // The assessment is finished only when its task is done and the day is marked assessed.
  const assessmentOpen =
    tasks.some((x) => x.kind === "day_assessment") &&
    (next?.kind === "day_assessment" || (!next && plan.assessedAt === null));
  const action = tasks.length === 0 ? "none" : assessmentOpen ? "assessment" : next ? "play" : "report";
  return { seq: plan.seq, tasks, next, remaining, planned, doneCount: tasks.length - pending.length, action };
}

function rowLabel(x: Row): string {
  const label = t(`today.kind.${x.kind}`);
  return x.setNumber === undefined ? label : label.replace("{k}", String(x.setNumber));
}

function Hero({ country, view }: { country: string; view: View | null }) {
  return (
    <div className="today-hero">
      <div className="today-hero-text">
        <p className="today-hero-eyebrow">
          {`${t("today.hero.eyebrow")} · ${country}`}
          {view && (
            <>
              {" · "}
              <span>{`${t("today.day")} ${view.seq}`}</span>
            </>
          )}
        </p>
        <h1>{t("today.hero.title")}</h1>
        {view?.action === "report" ? (
          <p role="status">{t("today.complete")}</p>
        ) : (
          <p>{t(view ? "today.hero.line" : "today.hero.line.start")}</p>
        )}
        {view && view.action !== "none" && (
          <a
            className="today-hero-action"
            href={
              view.action === "assessment"
                ? routeToHash({ name: "assessment" })
                : view.action === "play" && view.next
                  ? routeToHash(
                      view.next.taskId === "set" ? { name: "set" } : { name: "play", taskId: view.next.taskId },
                    )
                  : routeToHash({ name: "report", seq: null })
            }
          >
            {t(
              view.action === "assessment"
                ? "today.assessment.start"
                : view.action === "play"
                  ? "today.start"
                  : "today.report",
            )}
          </a>
        )}
      </div>
      <HeroIllustration className="today-hero-art" />
    </div>
  );
}

function PlanView({
  load,
  view,
  onRetry,
}: {
  load: Load;
  view: View | null;
  onRetry(): void;
}) {
  if (load.status === "loading")
    return <p role="status" className="today-note">{t("today.loading")}</p>;
  if (load.status === "error") {
    return (
      <div className="today-note">
        <p role="alert">{t(load.offline ? "today.offline" : "today.error")}</p>
        <button type="button" onClick={onRetry}>
          {t("today.retry")}
        </button>
      </div>
    );
  }
  if (!view) return null;
  const { tasks, next, remaining, planned, doneCount } = view;
  if (tasks.length === 0) return <p className="today-note">{t("today.empty")}</p>;
  const pct = planned > 0 ? Math.round(((planned - remaining) / planned) * 100) : 0;
  return (
    <>
      <div className="today-stats">
        <div className="card">
          <p className="muted">{t("today.stat.minutes")}</p>
          <p className="today-stat-value" data-testid="stat-minutes">
            <span className="today-stat-number">{remaining}</span>{" "}
            <span className="today-stat-unit">{t("today.stat.minutesUnit")}</span>
          </p>
          <div className="bar" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="card">
          <p className="muted">{t("today.stat.tasks")}</p>
          <p className="today-stat-value" data-testid="stat-tasks">
            <bdi dir="ltr">{`${doneCount} / ${tasks.length}`}</bdi>
          </p>
          <div className="bar" aria-hidden="true">
            <span style={{ width: `${Math.round((doneCount / tasks.length) * 100)}%` }} />
          </div>
        </div>
      </div>
      <div className="card today-plan">
        <h2>{t("today.plan.title")}</h2>
        <p>{t("today.plan.explain")}</p>
        <ol className="today-tasks">
          {tasks.map((x, i) => (
            <li key={x.taskId} className="task" data-status={x.status}>
              <span className="num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="today-task-text">
                <strong>{rowLabel(x)}</strong>
                <small className="today-task-sub">
                  {rowLabel(x)} · {x.minutes} {t("today.minutes")}
                </small>
              </div>
              {x.status === "done" ? (
                <span className="tag">{t("today.done")}</span>
              ) : x === next ? (
                <span className="tag today-next">{t("today.next")}</span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
      <div className="card today-goal">
        <ProgressRing value={doneCount} max={tasks.length} className="today-goal-ring" />
        <div>
          <h2>{t("today.goal.title")}</h2>
          <p>{t("today.goal.tasks")}</p>
          <a href={routeToHash({ name: "journal" })}>{t("today.goal.link")}</a>
        </div>
      </div>
    </>
  );
}

export default Today;
