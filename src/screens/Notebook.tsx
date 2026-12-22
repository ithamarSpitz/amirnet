import { useEffect, useState } from "react";
import { evaluateSense, type EvidenceEvent } from "../core/mastery.ts";
import type { SamplePack } from "../content/samplePack.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { MixedText } from "../i18n/MixedText.tsx";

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
      for (const event of events) {
        bySense.set(event.senseId, [...(bySense.get(event.senseId) ?? []), event]);
      }
      const evals = new Map(
        pack.senses.map(
          (sense) => [sense.id, evaluateSense(bySense.get(sense.id) ?? [], now)] as const,
        ),
      );
      const next = new Map<string, RuleState>();
      for (const rule of pack.rules) {
        const list = rule.senseIds.map((id) => evals.get(id));
        next.set(
          rule.id,
          list.some((evaluation) => evaluation === undefined || evaluation.state === "unseen")
            ? "unseen"
            : list.every((evaluation) => evaluation?.everVerifiedValid)
              ? "learned"
              : "progress",
        );
      }
      for (const rule of pack.grammarRules ?? []) {
        const evaluation = evaluateSense(bySense.get(`rule:${rule.id}`) ?? [], now);
        next.set(
          rule.id,
          evaluation.state === "unseen"
            ? "unseen"
            : evaluation.everVerifiedValid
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

  if (pack.rules.length === 0 && (pack.grammarRules?.length ?? 0) === 0) {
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
      {pack.rules.length > 0 && (
        <ul>
          {pack.rules.map((rule) => (
            <li key={rule.id} data-rule={rule.id}>
              <h2>
                <MixedText text={rule.title} />
              </h2>
              <p>
                <MixedText text={rule.body} />
              </p>
              <p>
                {t("notebook.words")}: {" "}
                {rule.senseIds.map((id, index) => (
                  <span key={id}>
                    {index > 0 ? ", " : ""}
                    <span lang="en" dir="ltr">
                      {pack.senses.find((sense) => sense.id === id)?.lemma ?? id}
                    </span>
                  </span>
                ))}
              </p>
              <p>{t(`notebook.state.${states.get(rule.id) ?? "unseen"}`)}</p>
            </li>
          ))}
        </ul>
      )}
      {(pack.grammarRules?.length ?? 0) > 0 && (
        <section>
          <h2>{t("notebook.grammar.title")}</h2>
          <ul>
            {pack.grammarRules?.map((rule) => (
              <li key={rule.id} data-rule={rule.id}>
                <h3>
                  <MixedText text={rule.title} />
                </h3>
                <p>
                  <MixedText text={rule.body} />
                </p>
                {rule.examples.map((example, index) => (
                  <p key={`${rule.id}-example-${index}`} lang="en" dir="ltr">
                    {example}
                  </p>
                ))}
                <p>{t(`notebook.state.${states.get(rule.id) ?? "unseen"}`)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
