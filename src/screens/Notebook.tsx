import { useEffect, useState } from "react";
import { evaluateSense, type EvidenceEvent } from "../core/mastery.ts";
import type { SamplePack } from "../content/samplePack.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";

type Props = { pack: SamplePack; store: LearningStore };
type RuleState = "unseen" | "learned" | "progress";

export function Notebook({ pack, store }: Props) {
  const [states, setStates] = useState<Map<string, RuleState> | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [events, now] = await Promise.all([
        store.listEvidenceEvents(),
        store.serverNow(),
      ]);
      const bySense = new Map<string, EvidenceEvent[]>();
      for (const e of events)
        bySense.set(e.senseId, [...(bySense.get(e.senseId) ?? []), e]);
      const evals = new Map(
        pack.senses.map(
          (s) => [s.id, evaluateSense(bySense.get(s.id) ?? [], now)] as const,
        ),
      );
      const next = new Map<string, RuleState>();
      for (const r of pack.rules) {
        const list = r.senseIds.map((id) => evals.get(id));
        next.set(
          r.id,
          list.some((e) => e === undefined || e.state === "unseen")
            ? "unseen"
            : list.every((e) => e?.everVerifiedValid)
              ? "learned"
              : "progress",
        );
      }
      if (live) setStates(next);
    })();
    return () => {
      live = false;
    };
  }, [pack, store]);

  if (pack.rules.length === 0) {
    return (
      <section>
        <h1>{t("notebook.title")}</h1>
        <p>{t("notebook.empty")}</p>
      </section>
    );
  }
  if (states === null) {
    return (
      <section>
        <h1>{t("notebook.title")}</h1>
        <p role="status">{t("notebook.loading")}</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>{t("notebook.title")}</h1>
      <ul>
        {pack.rules.map((r) => (
          <li key={r.id} data-rule={r.id}>
            <h2>{r.title}</h2>
            <p>{r.body}</p>
            <p>
              {t("notebook.words")}:{" "}
              {r.senseIds.map((id, i) => (
                <span key={id}>
                  {i > 0 ? ", " : ""}
                  <span lang="en" dir="ltr">
                    {pack.senses.find((s) => s.id === id)?.lemma ?? id}
                  </span>
                </span>
              ))}
            </p>
            <p>{t(`notebook.state.${states.get(r.id) ?? "unseen"}`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
