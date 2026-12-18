import { useEffect, useState } from "react";
import { openCountries, ROUTE } from "../content/route.ts";
import type { SamplePack } from "../content/samplePack.ts";
import { evaluateGate, type GateMissing } from "../core/gate.ts";
import { evaluateSense } from "../core/mastery.ts";
import { STUDY_TZ } from "../core/time.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import "../styles/journal.css";

type Props = { store: LearningStore; packs: Record<string, SamplePack> };

type Active = {
  countryId: string;
  missing: GateMissing[];
  eligible: boolean;
} | null;
type Loaded = {
  open: string[];
  active: Active;
  lemmas: Record<string, string>;
  mandatoryCount: number;
};

const timeFormat = new Intl.DateTimeFormat("he-IL", {
  timeZone: STUDY_TZ,
  dateStyle: "medium",
  timeStyle: "short",
});

function formatTime(d: Date): string {
  return timeFormat.format(d);
}

async function load(
  store: LearningStore,
  packs: Record<string, SamplePack>,
): Promise<Loaded> {
  const [unlocks, events, now] = await Promise.all([
    store.listUnlocks(),
    store.listEvidenceEvents(),
    store.serverNow(),
  ]);
  const open = openCountries(unlocks);
  const activeId = open[open.length - 1] ?? ROUTE[0];
  const pack = Object.hasOwn(packs, activeId) ? packs[activeId] : undefined;
  const lemmas: Record<string, string> = {};
  if (!pack)
    return {
      open,
      active: { countryId: activeId, missing: [], eligible: false },
      lemmas,
      mandatoryCount: 0,
    };

  const senseResults: Record<string, ReturnType<typeof evaluateSense>> = {};
  for (const s of pack.senses) {
    lemmas[s.id] = s.lemma;
    const own = events.filter((e) => e.senseId === s.id);
    const result = evaluateSense(own, now);
    // No evidence at all is reported by the gate as "no_evidence".
    if (result.state !== "unseen") senseResults[s.id] = result;
  }
  const gate = evaluateGate({
    countryId: activeId,
    mandatorySenseIds: pack.senses.map((s) => s.id),
    senseResults,
    conditions: { grammar: true, skills: true, story: true },
    unlockLog: unlocks,
  });
  return {
    open,
    active: {
      countryId: activeId,
      missing: gate.missing,
      eligible: gate.eligible,
    },
    lemmas,
    mandatoryCount: pack.senses.length,
  };
}

export function Journal({ store, packs }: Props) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load(store, packs).then(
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
  }, [store, packs]);

  if (failed) return <p role="alert">{t("journal.error")}</p>;
  if (!data) return <p>{t("journal.loading")}</p>;

  const { open, active, lemmas, mandatoryCount } = data;
  const activeHasPack = active !== null && Object.hasOwn(packs, active.countryId);
  const unmetWords =
    active?.missing.filter((m) => m.reason === "no_evidence" || m.reason === "not_verified").length ?? 0;
  const verified = Math.max(0, mandatoryCount - unmetWords);
  const valueText = t("journal.conditions.wordsValue")
    .replace("{done}", String(verified))
    .replace("{total}", String(mandatoryCount));
  return (
    <section dir="rtl" className="journal-layout">
      <h1>{t("journal.title")}</h1>
      <div className="journal-cols">
        <div className="journal-page">
          <span className="journal-ribbon" aria-hidden="true" />
          <h2>{t("journal.chapters.title")}</h2>
          <ol className="journey">
            {ROUTE.map((id) => {
              const isOpen = open.includes(id);
              const isActive = active?.countryId === id;
              const hasPack = Object.hasOwn(packs, id);
              return (
                <li
                  key={id}
                  className="journey-stop"
                  data-testid={`country-${id}`}
                  data-state={isActive ? "active" : isOpen ? "open" : "locked"}
                >
                  <h3>
                    {!isOpen && (
                      <span className="lock" aria-hidden="true">
                        🔒{" "}
                      </span>
                    )}
                    {t(`journal.country.${id}`)}
                  </h3>
                  <p>
                    {isActive
                      ? t("journal.status.active")
                      : isOpen
                        ? t("journal.status.open")
                        : t("journal.status.locked")}
                  </p>
                  {!isOpen && <p className="muted">{t("journal.locked.reason")}</p>}
                  {isActive && !hasPack && <p>{t("journal.content.notReady")}</p>}
                  {isActive && hasPack && active && (
                    <div className="journey-missing">
                      <h4>{t("journal.missing.title")}</h4>
                      {active.missing.length === 0 ? (
                        <p>{t("journal.ready")}</p>
                      ) : (
                        <ul>
                          {active.missing.map((m) => (
                            <li key={m.unit} data-testid={`missing-${m.unit}`}>
                              {Object.hasOwn(lemmas, m.unit) ? <span lang="en">{lemmas[m.unit]}</span> : null}{" "}
                              <span>{t(`journal.missing.${m.reason}`)}</span>
                              {m.reason === "not_verified" && (
                                <>
                                  {" "}
                                  <span data-testid={`next-check-${m.unit}`}>
                                    {m.nextCheckEarliest
                                      ? t("journal.nextCheck").replace("{time}", formatTime(m.nextCheckEarliest))
                                      : t("journal.nextCheck.unknown")}
                                  </span>
                                </>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {isActive && (
                    <a className="journey-continue" href="#today">
                      {t("journal.continue")}
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        {active && activeHasPack && (
          <aside className="card journal-conditions" aria-labelledby="journal-conditions-title">
            <h2 id="journal-conditions-title">{t("journal.conditions.title")}</h2>
            <p>{t("journal.conditions.words")}</p>
            <div
              className="bar"
              role="progressbar"
              aria-label={t("journal.conditions.words")}
              aria-valuemin={0}
              aria-valuemax={mandatoryCount}
              aria-valuenow={verified}
              aria-valuetext={valueText}
            >
              <span style={{ width: `${mandatoryCount === 0 ? 0 : (verified / mandatoryCount) * 100}%` }} />
            </div>
            <p className="muted">{valueText}</p>
            <ul className="conditions-list">
              {(["grammar", "skills", "story"] as const).map((name) => {
                const unmet = active.missing.some((m) => m.unit === name);
                return (
                  <li key={name} data-testid={`condition-${name}`} data-met={unmet ? "false" : "true"}>
                    {`${t(`journal.conditions.${name}`)}: ${unmet ? t("journal.conditions.notMet") : t("journal.conditions.met")}`}
                  </li>
                );
              })}
            </ul>
            <p role="note" className="muted">
              {t("journal.conditions.note")}
            </p>
          </aside>
        )}
      </div>
    </section>
  );
}
