import { useEffect, useState } from "react";
import { t } from "../i18n/index.ts";
import { CORE_PLAN } from "../sim/engine.ts";
import type { SimBank } from "../sim/bank.ts";
import {
  MIN_VALID_SIMULATIONS,
  formatRatio,
  readinessSummary,
  type ReadinessSummary,
  type SessionInput,
} from "../sim/report.ts";
import type { SimSessionFull, SimStore } from "../sim/simStore.ts";

type Props = { store: SimStore; bank: SimBank | null };

const TYPES = ["sentence_completion", "reading", "restatement"] as const;

const dateFormat = new Intl.DateTimeFormat("he-IL", {
  timeZone: "Asia/Jerusalem",
  dateStyle: "medium",
  timeStyle: "short",
});

type Other = { id: string; date: Date; mode: string; reasons: string[] };
type Loaded = { summary: ReadinessSummary; other: Other[] };

function toInput(s: SimSessionFull, bank: SimBank | null): SessionInput {
  const closed = s.sections.filter((x) => x.closedAt !== null);
  return {
    sessionId: s.id,
    mode: s.mode,
    status: s.status,
    disqualified: s.disqualified,
    closedPositions: closed.length,
    sections: closed.map((sec) => {
      const bankSection = bank?.sections.find((b) => b.id === sec.sectionId);
      const allocated =
        bankSection?.questions.length ??
        CORE_PLAN.find((p) => p.position === sec.position)?.questions ??
        0;
      let answered = 0;
      let correct = 0;
      for (const a of s.answers) {
        if (a.position !== sec.position || a.choice === null) continue;
        answered++;
        if (a.outcome !== null) {
          if (a.outcome === "correct") correct++;
        } else {
          const q = bankSection?.questions.find((x) => x.id === a.questionId);
          if (q && q.answer === a.choice) correct++;
        }
      }
      return { type: sec.sectionType, level: sec.level, allocated, correct, answered };
    }),
  };
}

async function load(store: SimStore, bank: SimBank | null): Promise<Loaded> {
  const sessions = await store.listSessions();
  const summary = readinessSummary(sessions.map((s) => toInput(s, bank)));
  const other: Other[] = [];
  for (const s of sessions) {
    const bad = summary.invalid.find((i) => i.sessionId === s.id);
    if (!bad) continue;
    other.push({ id: s.id, date: s.startedAt, mode: s.mode, reasons: bad.reasons });
  }
  return { summary, other };
}

function ratioLine(key: string, num: number, den: number): string {
  const value = formatRatio({ num, den });
  return t(key).replace("{value}", value ?? t("readiness.notMeasured"));
}

export function Readiness({ store, bank }: Props) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setData(null);
    load(store, bank).then(
      (d) => {
        if (!cancelled) setData(d);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, bank, attempt]);

  if (failed)
    return (
      <div role="alert" dir="rtl">
        <p>{t("readiness.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("readiness.retry")}
        </button>
      </div>
    );
  if (!data) return <p role="status">{t("readiness.loading")}</p>;

  const { summary, other } = data;
  return (
    <section dir="rtl" className="card">
      <h1>{t("readiness.title")}</h1>
      <p data-testid="valid-count">
        {t("readiness.valid.count")
          .replace("{n}", String(summary.validCount))
          .replace("{min}", String(MIN_VALID_SIMULATIONS))}
      </p>
      {!summary.enoughData && <p>{t("readiness.notEnough")}</p>}

      <section>
        <h2>{t("readiness.types.title")}</h2>
        {TYPES.map((type) => {
          const c = Object.hasOwn(summary.byType, type)
            ? summary.byType[type]
            : undefined;
          const levels = summary.byTypeLevel
            .filter((l) => l.type === type)
            .sort((a, b) => a.level - b.level);
          return (
            <div key={type} data-testid={`type-${type}`}>
              <h3>{t(`readiness.type.${type}`)}</h3>
              {c ? (
                <>
                  <p>{ratioLine("readiness.ratio.allocated", c.correct, c.allocated)}</p>
                  <p>{ratioLine("readiness.ratio.answered", c.correct, c.answered)}</p>
                  <ul>
                    {levels.map((l) => (
                      <li key={l.level} data-testid={`level-${type}-${l.level}`}>
                        {t("readiness.level").replace("{level}", String(l.level))}
                        {": "}
                        {ratioLine("readiness.ratio.allocated", l.correct, l.allocated)}
                        {" · "}
                        {ratioLine("readiness.ratio.answered", l.correct, l.answered)}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <p>{t("readiness.notMeasured")}</p>
                  <p>{t("readiness.notMeasured")}</p>
                </>
              )}
            </div>
          );
        })}
      </section>

      <section>
        <h2>{t("readiness.other.title")}</h2>
        {other.length === 0 ? (
          <p>{t("readiness.other.empty")}</p>
        ) : (
          <ul>
            {other.map((o) => (
              <li key={o.id} data-testid={`other-${o.id}`}>
                <span>{dateFormat.format(o.date)}</span>{" "}
                <span>
                  {t(
                    o.mode === "readiness"
                      ? "readiness.other.mode.readiness"
                      : "readiness.other.mode.practice",
                  )}
                </span>
                {": "}
                <span>{o.reasons.map((r) => t(`readiness.reason.${r}`)).join("، ")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p>{t("readiness.note")}</p>
    </section>
  );
}
