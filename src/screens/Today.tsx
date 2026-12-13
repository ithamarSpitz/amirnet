import { useEffect, useState } from "react";
import {
  StoreError,
  type LearningStore,
  type StoredPlan,
} from "../data/learningStore.ts";
import type { EvidenceEvent } from "../core/mastery.ts";
import { planToday } from "../learning/planToday.ts";
import { routeToHash } from "../app/router.ts";
import { t } from "../i18n/index.ts";

type Props = {
  store: LearningStore;
  senseIds: string[];
  /** Whether a task can be played with the content shown now (see planToday). */
  playable?: (taskId: string, events: EvidenceEvent[]) => boolean;
  fatigue: string | null;
  onFatigue(id: string): void;
};

const FATIGUE = [
  { id: "alert", key: "today.fatigue.alert" },
  { id: "normal", key: "today.fatigue.normal" },
  { id: "tired", key: "today.fatigue.tired" },
  { id: "veryTired", key: "today.fatigue.veryTired" },
] as const;

type Load =
  | { status: "loading" }
  | { status: "ready"; plan: StoredPlan }
  | { status: "error"; offline: boolean };

export function Today({ store, senseIds, playable, fatigue, onFatigue }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    if (fatigue === null) return;
    let cancelled = false;
    setLoad({ status: "loading" });
    planToday(store, senseIds, playable).then(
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
      <PlanView load={load} onRetry={() => setAttempt((n) => n + 1)} />
    </section>
  );
}

function PlanView({ load, onRetry }: { load: Load; onRetry(): void }) {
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
  return (
    <div>
      <p>{t("today.plan.explain")}</p>
      <ol>
        {tasks.map((x) => (
          <li key={x.taskId}>
            {t(`today.kind.${x.kind}`)} · {x.minutes} {t("today.minutes")}
            {x.status === "done" && <> · {t("today.done")}</>}
          </li>
        ))}
      </ol>
      {next ? (
        <>
          <p>
            {t("today.remaining")} {remaining}
          </p>
          <a href={routeToHash({ name: "play", taskId: next.taskId })}>
            {t("today.start")}
          </a>
        </>
      ) : (
        <p role="status">{t("today.complete")}</p>
      )}
    </div>
  );
}

export default Today;
