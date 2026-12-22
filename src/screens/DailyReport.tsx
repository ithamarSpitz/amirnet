import { useEffect, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { LearningStore, StoredPlan } from "../data/learningStore";
import { t } from "../i18n/index.ts";
import { buildDailyReport, buildGamesPart, buildGrammarPart, buildSpellingPart, type GamesPart, type GrammarPart, type DailyReport as Report, type SpellingPart } from "../learning/dailyReport.ts";
import { analyseSpelling } from "../learning/spellingPatterns.ts";
import "../styles/journal.css";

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
  | { status: "ready"; plan: StoredPlan; report: Report; spelling: SpellingPart | null; games: GamesPart; grammar: GrammarPart; isCurrent: boolean; unlocked: boolean };

const NO_FALLBACK: SamplePack[] = [];

type Ratio = { correct: number; total: number };

/** Bars of same-day results; the text lines next to it are the text equivalent. */
function ResultBars({ rows, label }: { rows: Ratio[]; label: string }) {
  const shown = rows.filter((r) => r.total > 0);
  if (shown.length === 0) return null;
  return (
    <svg className="chart" viewBox={`0 0 ${shown.length * 40} 100`} role="img" aria-label={label} preserveAspectRatio="none">
      {shown.map((r, i) => {
        const h = Math.round((r.correct / r.total) * 100);
        return <rect key={i} x={i * 40 + 6} y={100 - h} width={28} height={h} rx={4} fill="var(--green)" />;
      })}
    </svg>
  );
}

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
      const itemKinds = new Map(packs.flatMap((p) => p.exercises).map((e) => [e.id, e.kind]));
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
        itemKindOf: (id) => itemKinds.get(id) ?? null,
      });
      // Spelling-only reads: a failure leaves the rest of the report intact.
      let spelling: SpellingPart | null;
      try {
        const lemmas = new Map(packs.flatMap((p) => p.senses).map((x) => [x.id, x.lemma]));
        const [errors, summaries] = await Promise.all([store.listSpellingErrors(), store.listLearningDays()]);
        const ordered = [...summaries].sort((a, b) => a.seq - b.seq);
        const days = await Promise.all(
          ordered.map(async (sm) => {
            const [p, at] = await Promise.all([store.getPlanBySeq(sm.seq), store.listPlanAttempts(sm.id)]);
            return {
              planId: sm.id,
              seq: sm.seq,
              tasks: (p?.tasks ?? []).map((x) => ({ taskId: x.taskId, status: x.status })),
              attempts: at,
            };
          }),
        );
        const statuses = analyseSpelling({
          errors,
          days,
          lemmaOf: (id) => lemmas.get(id),
          currentSeq: ordered.reduce((m, d) => Math.max(m, d.seq), 0),
        });
        spelling = buildSpellingPart({ planId: plan.id, attempts, errors, statuses });
      } catch {
        spelling = null;
      }
      const games = buildGamesPart({ planId: plan.id, attempts });
      const grammar = buildGrammarPart({ planId: plan.id, attempts, tasks: plan.tasks });
      const first = attempts.reduce<number | null>(
        (m, a) => (m === null || a.submittedAt.getTime() < m ? a.submittedAt.getTime() : m),
        null,
      );
      const unlocked = first !== null && unlocks.some((u) => u.unlockedAt.getTime() >= first);
      return { status: "ready", plan, report, spelling, games, grammar, isCurrent: current?.id === plan.id, unlocked } as const;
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

  const { plan, report, spelling, games, grammar, isCurrent, unlocked } = load;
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
  const wordSkills = report.wordSkills;

  return (
    <section className="report-screen">
      <h1>{t("report.title")}</h1>
      <h2>
        {t("report.day")} {plan.seq}
      </h2>
      {!assessed && <p role="note">{t("report.notAssessed")}</p>}
      {unlocked && <p role="status">{t("play.unlocked")}</p>}
      {!report.hasDetail && !spelling?.hasSlots && games.played === 0 && grammar.items.total === 0 ? (
        <p>{t("report.noDetail")}</p>
      ) : !report.hasDetail ? null : (
        <section className="card" aria-labelledby="report-sameday">
          <p>
            {t("report.studied")}: {words(report.studied)}
          </p>
          <h3 id="report-sameday">{t("report.sameDay.heading")}</h3>
          <p role="note">{t("report.sameDay.note")}</p>
          <ResultBars
            label={t("report.chart.summary")}
            rows={[report.independentRecall, ...(report.assessment !== null ? [report.assessment] : [])]}
          />
          <div className="stat-tiles">
            <p className="stat-tile">
              {t("report.recall")} {report.independentRecall.correct} {t("report.of")} {report.independentRecall.total}
            </p>
            {report.assessment !== null && (
              <p className="stat-tile">
                {t("report.assessment")} {report.assessment.correct} {t("report.of")} {report.assessment.total}
              </p>
            )}
          </div>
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
        </section>
      )}
      {report.practice.total > 0 && (
        <p className="stat-tile">
          {t("report.practiceRounds")} {report.practice.correct} {t("report.practiceCorrect")} {t("report.of")}{" "}
          {report.practice.total}
        </p>
      )}
      {wordSkills && wordSkills.rows.length > 0 && (
        <section className="card" aria-labelledby="report-word-skills">
          <h3 id="report-word-skills">{t("report.wordSkills.heading")}</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("report.wordSkills.word")}</th>
                <th scope="col">{t("report.wordSkills.meaning")}</th>
                <th scope="col">{t("report.wordSkills.spelling")}</th>
                <th scope="col">{t("report.wordSkills.focus")}</th>
              </tr>
            </thead>
            <tbody>
              {wordSkills.rows.map((row) => (
                <tr key={row.senseId}>
                  <th scope="row" lang="en" dir="ltr">{word(row.senseId)}</th>
                  <td>{t(`report.wordSkills.status.${row.meaning}`)}</td>
                  <td>{t(`report.wordSkills.status.${row.spelling}`)}</td>
                  <td>{t(`report.wordSkills.focus.${row.focus}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(["meaning", "spelling"] as const).map((skill) => {
            const totals = wordSkills.totals[skill];
            return (
              <p key={skill}>
                {t(`report.wordSkills.total.${skill}`)}: {t("report.wordSkills.status.knows")} {totals.knows},{" "}
                {t("report.wordSkills.status.needs_practice")} {totals.needs_practice},{" "}
                {t("report.wordSkills.status.not_checked")} {totals.not_checked}
              </p>
            );
          })}
        </section>
      )}
      {report.hasDetail && (
        <section className="card" aria-labelledby="report-longterm">
          <h3 id="report-longterm">{t("report.longTerm.heading")}</h3>
          <ul className="plain-list">
            {report.longTerm.map((l) => (
              <li key={l.senseId}>
                {word(l.senseId)}: {t(l.confirmed ? "report.longTerm.confirmed" : "report.longTerm.notYet")}
              </li>
            ))}
          </ul>
        </section>
      )}
      {grammar.items.total > 0 && (
        <section className="card">
          <h3>{t("report.grammar.heading")}</h3>
          <p>
            {t("report.grammar.lessons")} {grammar.lessons}. {t("report.grammar.checks")} {grammar.checks}.{" "}
            {t("report.grammar.right")} {grammar.items.correct} {t("report.of")} {grammar.items.total}
          </p>
        </section>
      )}
      {games.played > 0 && (
        <section className="card">
          <h3>{t("report.games.heading")}</h3>
          <p>
            {t("report.games.played")} {games.played}. {t("report.games.right")} {games.checks.correct}{" "}
            {t("report.of")} {games.checks.total}
          </p>
        </section>
      )}
      <section className="card">
      <h3>{t("report.spelling.heading")}</h3>
      {spelling === null ? (
        <p>{t("report.spelling.unavailable")}</p>
      ) : (
        <>
          <p role="note">{t("report.spelling.note")}</p>
          {spelling.rows.length === 0 ? (
            <p>{t("report.spelling.none")}</p>
          ) : (
            <ul>
              {spelling.rows.map((r) => (
                <li key={r.category}>
                  {t(`spelling.name.${r.category}`)}: {r.errors} {t("report.spelling.errors")}.{" "}
                  {t(`spelling.rule.${r.category}.short`)}
                </li>
              ))}
            </ul>
          )}
          {spelling.practice !== null && (
            <p>
              {t("report.spelling.practice")} {spelling.practice.correct} {t("report.of")} {spelling.practice.total}
            </p>
          )}
          {spelling.transfer !== null && (
            <p>
              {t("report.spelling.transfer")}
              {spelling.transfer.applied} {t("report.of")} {spelling.transfer.counted}
            </p>
          )}
        </>
      )}
      </section>
      {failed && <p role="alert">{t("report.error")}</p>}
      <div className="report-actions">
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
      </div>
    </section>
  );
}

export default DailyReport;
