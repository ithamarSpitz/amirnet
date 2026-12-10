import { useEffect, useState } from "react";
import type { SamplePack } from "../content/samplePack.ts";
import { evaluateGate, type GateMissing } from "../core/gate.ts";
import { evaluateSense } from "../core/mastery.ts";
import { STUDY_TZ } from "../core/time.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";

type Props = { store: LearningStore; packs: Record<string, SamplePack> };

const ROUTE = ["switzerland", "england", "italy", "japan"] as const;

type Active = {
  countryId: string;
  missing: GateMissing[];
  eligible: boolean;
} | null;
type Loaded = {
  open: string[];
  active: Active;
  lemmas: Record<string, string>;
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
  // A log entry for a country means its gate was passed, so the next country opens.
  const open = ROUTE.filter(
    (_, i) => i === 0 || unlocks.some((u) => u.countryId === ROUTE[i - 1]),
  );
  const activeId = open[open.length - 1] ?? ROUTE[0];
  const pack = Object.hasOwn(packs, activeId) ? packs[activeId] : undefined;
  const lemmas: Record<string, string> = {};
  if (!pack)
    return {
      open,
      active: { countryId: activeId, missing: [], eligible: false },
      lemmas,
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

  const { open, active, lemmas } = data;
  return (
    <main dir="rtl">
      <h1>{t("journal.title")}</h1>
      <ol>
        {ROUTE.map((id) => {
          const isOpen = open.includes(id);
          const isActive = active?.countryId === id;
          const hasPack = Object.hasOwn(packs, id);
          return (
            <li
              key={id}
              data-testid={`country-${id}`}
              data-state={isActive ? "active" : isOpen ? "open" : "locked"}
            >
              <h2>{t(`journal.country.${id}`)}</h2>
              <p>
                {isActive
                  ? t("journal.status.active")
                  : isOpen
                    ? t("journal.status.open")
                    : t("journal.status.locked")}
              </p>
              {!isOpen && <p>{t("journal.locked.reason")}</p>}
              {isActive && !hasPack && <p>{t("journal.content.notReady")}</p>}
              {isActive && hasPack && active && (
                <section>
                  <h3>{t("journal.missing.title")}</h3>
                  {active.missing.length === 0 ? (
                    <p>{t("journal.ready")}</p>
                  ) : (
                    <ul>
                      {active.missing.map((m) => (
                        <li key={m.unit} data-testid={`missing-${m.unit}`}>
                          {Object.hasOwn(lemmas, m.unit) ? (
                            <span lang="en">{lemmas[m.unit]}</span>
                          ) : null}{" "}
                          <span>{t(`journal.missing.${m.reason}`)}</span>
                          {m.reason === "not_verified" && (
                            <>
                              {" "}
                              <span data-testid={`next-check-${m.unit}`}>
                                {m.nextCheckEarliest
                                  ? t("journal.nextCheck").replace(
                                      "{time}",
                                      formatTime(m.nextCheckEarliest),
                                    )
                                  : t("journal.nextCheck.unknown")}
                              </span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
