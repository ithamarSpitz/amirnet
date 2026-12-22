import { useEffect, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { LearningStore } from "../data/learningStore";
import { t } from "../i18n/index.ts";
import { withoutRuleEvidence } from "../learning/grammarTasks.ts";
import { buildDailyReport } from "../learning/dailyReport.ts";
import { buildProgress, buildSpellingProgress, type Progress as Data, type SpellingRow } from "../learning/progress.ts";
import { loadSpellingAnalysis } from "../learning/spellingPatterns.ts";
import "../styles/journal.css";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  fallbackPacks?: SamplePack[];
};

type Load = { status: "loading" } | { status: "error"; offline: boolean } | { status: "ready"; data: Data; spelling: SpellingRow[] | null };

const NO_FALLBACK: SamplePack[] = [];

export function Progress({ store, pack, fallbackPacks = NO_FALLBACK }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    (async () => {
      const skills = new Map([pack, ...fallbackPacks].flatMap((p) => p.exercises).map((e) => [e.id, e.skill as string]));
      const [summaries, allEvents, now] = await Promise.all([
        store.listLearningDays(),
        store.listEvidenceEvents(),
        store.serverNow(),
      ]);
      // Grammar rule evidence never reaches the vocabulary views.
      const events = withoutRuleEvidence(allEvents);
      const days = await Promise.all(
        summaries.map(async (s) => {
          const plan = await store.getPlanBySeq(s.seq);
          const attempts = await store.listPlanAttempts(s.id);
          const report = plan
            ? buildDailyReport({
                planId: s.id,
                taskIds: [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId),
                attempts,
                events,
                now,
                skillOf: (id) => skills.get(id) ?? (id.startsWith("gen:") ? "vocabulary" : null),
              })
            : null;
          return { seq: s.seq, localDay: s.localDay, assessed: s.assessedAt !== null, report };
        }),
      );
      const lemmas = new Map([pack, ...fallbackPacks].flatMap((p) => p.senses).map((x) => [x.id, x.lemma]));
      // Spelling-only reads: a failure leaves the rest of Progress intact.
      const spelling = await loadSpellingAnalysis(store, (id) => lemmas.get(id)).then(
        buildSpellingProgress,
        () => null,
      );
      return { data: buildProgress({ days, events, now }), spelling };
    })().then(
      ({ data, spelling }) => {
        if (!cancelled) setLoad({ status: "ready", data, spelling });
      },
      (e: unknown) => {
        if (!cancelled) setLoad({ status: "error", offline: (e as { code?: string } | null)?.code === "offline" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, attempt]);

  if (load.status === "loading") return <p role="status">{t("progress.loading")}</p>;
  if (load.status === "error") {
    return (
      <div role="alert">
        <p>{load.offline ? t("app.offline") : t("progress.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("progress.retry")}
        </button>
      </div>
    );
  }

  const d = load.data;
  const spellingRows = load.spelling;
  const lemma = new Map([pack, ...fallbackPacks].flatMap((p) => p.senses).map((s) => [s.id, s.lemma]));
  const word = (id: string): string => lemma.get(id) ?? id;
  const words = (ids: string[]): string => (ids.length === 0 ? t("progress.none") : ids.map(word).join(", "));
  const skillName = (id: string): string => {
    const label = t(`report.skill.${id}`);
    return label.startsWith("[[") ? id : label;
  };
  const recurring = (list: { id: string; days: number }[], name: (id: string) => string): string =>
    list.length === 0
      ? t("progress.none")
      : list.map((r) => `${name(r.id)} (${r.days} ${t("progress.recurring.days")})`).join(", ");

  return (
    <section className="progress-screen">
      <h1>{t("progress.title")}</h1>
      {d.days.length === 0 ? (
        <p>{t("progress.empty")}</p>
      ) : (
        <>
          <div className="stat-tiles">
            <p className="stat-tile">{`${t("progress.completedDays")}: ${d.completedDays}`}</p>
            <p className="stat-tile">{`${t("progress.studied")}: ${d.studied.length}`}</p>
            <p className="stat-tile">{`${t("progress.confirmed")}: ${d.confirmed.length}`}</p>
          </div>
          <section className="card" aria-labelledby="progress-longterm">
            <h2 id="progress-longterm">{t("progress.longTerm.heading")}</h2>
            <p role="note">{t("progress.confirmedNote")}</p>
            <p>
              {t("progress.needReview")}: {words(d.needReview)}
            </p>
          </section>
          <section className="card" aria-labelledby="progress-scores">
            <h2 id="progress-scores">{t("progress.scores")}</h2>
            {d.trend.length === 0 ? (
              <p>{t("progress.noScores")}</p>
            ) : (
              <>
                <svg
                  className="chart"
                  viewBox={`0 0 ${d.trend.length * 40} 100`}
                  role="img"
                  aria-label={t("progress.chart.summary")}
                  preserveAspectRatio="none"
                >
                  {d.trend.map((s, i) => (
                    <rect
                      key={s.seq}
                      x={i * 40 + 6}
                      y={100 - s.percent}
                      width={28}
                      height={s.percent}
                      rx={4}
                      fill="var(--green)"
                    />
                  ))}
                </svg>
                <ul className="plain-list">
                  {d.trend.map((s) => (
                    <li key={s.seq}>
                      {t("progress.day")} {s.seq}: {s.correct} {t("progress.of")} {s.total} ({s.percent}%){" "}
                      <progress value={s.percent} max={100} aria-hidden="true" />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {d.improvement !== null && (
              <p>
                {t("progress.improvement")}: <span dir="ltr">{d.improvement > 0 ? `+${d.improvement}` : d.improvement}</span>
              </p>
            )}
          </section>
          <section className="card" aria-labelledby="progress-recurring">
            <h2 id="progress-recurring">{t("progress.recurring.senses")}</h2>
            <p>{recurring(d.recurring.senses, word)}</p>
            <p>
              {t("progress.recurring.skills")}: {recurring(d.recurring.skills, skillName)}
            </p>
          </section>
          <section className="card" aria-labelledby="progress-spelling">
          <h2 id="progress-spelling">{t("progress.spelling.heading")}</h2>
          {spellingRows === null ? (
            <p>{t("progress.spelling.unavailable")}</p>
          ) : spellingRows.length === 0 ? (
            <p>{t("progress.spelling.none")}</p>
          ) : (
            <ul>
              {spellingRows.map((r) => (
                <li key={r.category}>
                  {t(`spelling.name.${r.category}`)}: {t(`progress.spelling.status.${r.status}`)},{" "}
                  {t(`progress.spelling.trend.${r.verdict}`)}
                  {r.rates.length > 0 && (
                    <>
                      {" "}
                      ({t("progress.spelling.rates")}: <span dir="ltr">{r.rates.map((x) => `${x}%`).join(" ")}</span>)
                    </>
                  )}
                  {r.transfer !== null && (
                    <>
                      {" "}
                      {t("progress.spelling.transfer")} {r.transfer.applied} {t("progress.spelling.transferOf")}{" "}
                      {r.transfer.total}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          </section>
          <section className="card" aria-labelledby="progress-past">
          <h2 id="progress-past">{t("progress.pastDays")}</h2>
          <ul className="plain-list">
            {d.days.map((day) => (
              <li key={day.seq}>
                <a href={`#report/${day.seq}`}>
                  {t("progress.day")} {day.seq} ({day.localDay})
                </a>
                {!day.assessed && <> {t("progress.notAssessed")}</>}
              </li>
            ))}
          </ul>
          </section>
        </>
      )}
    </section>
  );
}

export default Progress;
