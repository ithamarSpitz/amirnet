import { withoutRuleEvidence } from "../learning/grammarTasks.ts";
import { useEffect, useId, useState } from "react";
import {
  evaluateSense,
  type EvidenceEvent,
  type SenseState,
} from "../core/mastery.ts";
import type { SamplePack } from "../content/samplePack.ts";
import type { LearningStore } from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";
import { recordShown } from "../learning/shownSentences.ts";

type Props = {
  pack: SamplePack;
  store: LearningStore;
  initialQuery?: string;
};

const STATE_KEY: Record<SenseState, string> = {
  unseen: "dictionary.state.unseen",
  learning: "dictionary.state.learning",
  initial_evidence: "dictionary.state.waiting",
  delayed_due: "dictionary.state.waiting",
  verified: "dictionary.state.verified",
  relearning: "dictionary.state.relearning",
};

export function Dictionary({ pack, store, initialQuery = "" }: Props) {
  const inputId = useId();
  const [query, setQuery] = useState(initialQuery);
  const [states, setStates] = useState<Map<string, SenseState> | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [events, now] = await Promise.all([
        store.listEvidenceEvents(),
        store.serverNow(),
      ]);
      const bySense = new Map<string, EvidenceEvent[]>();
      for (const e of withoutRuleEvidence(events))
        bySense.set(e.senseId, [...(bySense.get(e.senseId) ?? []), e]);
      const next = new Map<string, SenseState>();
      for (const s of pack.senses) {
        next.set(s.id, evaluateSense(bySense.get(s.id) ?? [], now).state);
      }
      if (live) setStates(next);
    })();
    return () => {
      live = false;
    };
  }, [pack, store]);

  const q = query.trim().toLowerCase();
  const results =
    q === ""
      ? []
      : pack.senses.filter(
          (s) =>
            s.lemma.toLowerCase().startsWith(q) ||
            s.gloss.toLowerCase().includes(q),
        );

  // Report what is displayed: the example of every entry shown while a learning day is current.
  const shownExamples = states === null ? "" : results.map((s) => s.example).join("\n");
  useEffect(() => {
    if (shownExamples === "") return;
    let live = true;
    void store.getCurrentPlan().then(
      (plan) => {
        if (live && plan) recordShown(plan.id, shownExamples.split("\n"));
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [shownExamples, store]);

  return (
    <section className="card">
      <h1>{t("dictionary.title")}</h1>
      <label htmlFor={inputId}>{t("dictionary.search")}</label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {q === "" ? (
        <p>{t("dictionary.hint")}</p>
      ) : results.length === 0 ? (
        <p role="status">{t("dictionary.notFound")}</p>
      ) : states === null ? (
        <p role="status">{t("dictionary.loading")}</p>
      ) : (
        <ul>
          {results.map((s) => (
            <li key={s.id}>
              <p>
                <strong lang="en" dir="ltr">
                  {s.lemma}
                </strong>{" "}
                <span lang="en" dir="ltr">
                  {s.pos}
                </span>
              </p>
              <p lang="en" dir="ltr">
                {s.example}
              </p>
              <p>
                {t("dictionary.gloss")}: {s.gloss}
              </p>
              <p>
                {t("dictionary.state")}:{" "}
                {t(STATE_KEY[states.get(s.id) ?? "unseen"])}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
