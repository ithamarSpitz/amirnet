import { useEffect, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { LearningStore, StoredPlan } from "../data/learningStore";
import { t } from "../i18n/index.ts";
import { buildDailyReport, type DailyReport as Report } from "../learning/dailyReport.ts";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  fallbackPacks?: SamplePack[];
  /** The learning day to report on; null is the current one. */
  seq: number | null;
  onPractice(): void;
  /** Starts the next learning day and opens Today on it. */
  onNextDay(): Promise<void>;
  onDone(): void;
};

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; plan: StoredPlan; report: Report; isCurrent: boolean; unlocked: boolean };

const NO_FALLBACK: SamplePack[] = [];

export function DailyReport({ store, pack, fallbackPacks = NO_FALLBACK, seq, onPractice, onNextDay, onDone }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    (async () => {
      const current = await store.getCurrentPlan();
      const plan = seq === null ? current : await store.getPlanBySeq(seq);
      if (!plan) return { status: "missing" } as const;
      const packs = [pack, ...fallbackPacks];
      const skills = new Map(packs.flatMap((p) => p.exercises).map((e) => [e.id, e.skill as string]));
      const [attempts, events, now, unlocks] = await Promise.all([
        store.listPlanAttempts(plan.id),
        store.listEvidenceEvents(),
        store.serverNow(),
        store.listUnlocks(),
      ]);
      const report = buildDailyReport({
        planId: plan.id,
        taskIds: [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId),
        attempts,
        events,
        now,
        skillOf: (id) => skills.get(id) ?? (id.startsWith("gen:") ? "vocabulary" : null),
      });
      const first = attempts.reduce<number | null>(
        (m, a) => (m === null || a.submittedAt.getTime() < m ? a.submittedAt.getTime() : m),
        null,
      );
      const unlocked = first !== null && unlocks.some((u) => u.unlockedAt.getTime() >= first);
      return { status: "ready", plan, report, isCurrent: current?.id === plan.id, unlocked } as const;
    })().then(
      (l) => {
        if (!cancelled) setLoad(l);
      },
      () => {
        if (!cancelled) setLoad({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, seq, attempt]);

  if (load.status === "loading") return <p role="status">{t("report.loading")}</p>;
  if (load.status === "missing") {
    return (
      <div role="alert">
        <p>{t("report.missing")}</p>
        <button type="button" onClick={onDone}>
          {t("report.backToday")}
        </button>
      </div>
    );
  }
  if (load.status === "error") {
    return (
      <div role="alert">
        <p>{t("report.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("report.retry")}
        </button>
      </div>
    );
  }

  const { plan, report, isCurrent, unlocked } = load;
  const packs = [pack, ...fallbackPacks];
  const lemma = new Map(packs.flatMap((p) => p.senses).map((s) => [s.id, s.lemma]));
  const word = (id: string): string => lemma.get(id) ?? id;
  const words = (ids: string[]): string => (ids.length === 0 ? t("report.none") : ids.map(word).join(", "));
  const skillName = (id: string): string => {
    const label = t(`report.skill.${id}`);
    return label.startsWith("[[") ? id : label;
  };
  const assessed = plan.assessedAt !== null;
  const actions = isCurrent && assessed;

  return (
    <section>
      <h1>{t("report.title")}</h1>
      <h2>
        {t("report.day")} {plan.seq}
      </h2>
      {!assessed && <p role="note">{t("report.notAssessed")}</p>}
      {unlocked && <p role="status">{t("play.unlocked")}</p>}
      {!report.hasDetail ? (
        <p>{t("report.noDetail")}</p>
      ) : (
        <>
          <p>
            {t("report.studied")}: {words(report.studied)}
          </p>
          <h3>{t("report.sameDay.heading")}</h3>
          <p role="note">{t("report.sameDay.note")}</p>
          <p>
            {t("report.recall")} {report.independentRecall.correct} {t("report.of")} {report.independentRecall.total}
          </p>
          {report.assessment !== null && (
            <p>
              {t("report.assessment")} {report.assessment.correct} {t("report.of")} {report.assessment.total}
            </p>
          )}
          <p>
            {t("report.strengths")}: {words(report.strengths)}
          </p>
          <p>
            {t("report.recurring.senses")}: {words(report.recurringErrors.senses)}
          </p>
          <p>
            {t("report.recurring.skills")}:{" "}
            {report.recurringErrors.skills.length === 0
              ? t("report.none")
              : report.recurringErrors.skills.map(skillName).join(", ")}
          </p>
          <p>
            {t("report.needsPractice")}: {words(report.needsPractice)}
          </p>
        </>
      )}
      {report.practice.total > 0 && (
        <p>
          {t("report.practiceRounds")} {report.practice.correct} {t("report.practiceCorrect")} {t("report.of")}{" "}
          {report.practice.total}
        </p>
      )}
      {report.hasDetail && (
        <>
          <h3>{t("report.longTerm.heading")}</h3>
          <ul>
            {report.longTerm.map((l) => (
              <li key={l.senseId}>
                {word(l.senseId)}: {t(l.confirmed ? "report.longTerm.confirmed" : "report.longTerm.notYet")}
              </li>
            ))}
          </ul>
        </>
      )}
      {failed && <p role="alert">{t("report.error")}</p>}
      {actions && (
        <>
          <button type="button" onClick={onPractice}>
            {t("report.practice.again")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setFailed(false);
              onNextDay().then(
                () => setBusy(false),
                () => {
                  setBusy(false);
                  setFailed(true);
                },
              );
            }}
          >
            {t("report.nextDay")}
          </button>
        </>
      )}
      <button type="button" onClick={onDone}>
        {t("report.backToday")}
      </button>
    </section>
  );
}

export default DailyReport;
