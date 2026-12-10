import { useRef, useState } from "react";
import type { SamplePack } from "../content/samplePack";
import type { Exercise } from "../content/exercise";
import type { LearningStore } from "../data/learningStore";
import { GameShell, type GameResult } from "../games/GameShell.tsx";
import { t } from "../i18n/index.ts";
import { recordAnswer } from "../learning/attempt.ts";
import {
  DIAGNOSIS_SKILLS,
  diagnosisItems,
  summarizeDiagnosis,
  type DiagnosisResult,
} from "../learning/diagnosis.ts";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  onDone(): void;
};

export function Diagnosis({ store, pack, onDone }: Props) {
  const [items] = useState<Exercise[]>(() => diagnosisItems(pack.exercises));
  const [index, setIndex] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [results, setResults] = useState<DiagnosisResult[]>([]);
  const operationIds = useRef(new Map<string, string>());

  const glosses = new Map(pack.senses.map((s) => [s.id, s.gloss]));
  const exercise = items[index];

  if (stopped || exercise === undefined) {
    const summary = summarizeDiagnosis(results);
    return (
      <section>
        <h2>{t("diagnosis.report.title")}</h2>
        <ul>
          {DIAGNOSIS_SKILLS.map((skill) => {
            const s = summary[skill];
            return (
              <li key={skill}>
                <strong>{t(`diagnosis.skill.${skill}`)}</strong>{" "}
                {t("diagnosis.answered")} {s.answered}{" "}
                {s.status === "measured"
                  ? `${t("diagnosis.known")} ${s.knownIndependently} ${t("diagnosis.of")} ${s.answered}`
                  : t("diagnosis.not_measured")}
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={onDone}>
          {t("diagnosis.finish")}
        </button>
      </section>
    );
  }

  async function onResult(r: GameResult) {
    if (exercise === undefined) return;
    let operationId = operationIds.current.get(exercise.id);
    if (operationId === undefined) {
      operationId = crypto.randomUUID();
      operationIds.current.set(exercise.id, operationId);
    }
    await recordAnswer(store, {
      taskId: "diagnosis",
      attemptOrdinal: 1,
      exercise,
      phase: "practice",
      response: r.response,
      confidence: r.confidence,
      aided: r.aided,
      operationId,
    });
    setResults((prev) => [
      ...prev,
      { skill: exercise.skill, outcome: r.outcome, confidence: r.confidence, aided: r.aided },
    ]);
  }

  return (
    <div>
      <h1>{t("diagnosis.title")}</h1>
      <GameShell
        key={exercise.id}
        exercise={exercise}
        askConfidence
        glossFor={(id) => glosses.get(id) ?? ""}
        explanations={pack.explanations[exercise.id] ?? null}
        onResult={onResult}
        onFinish={() => setIndex((i) => i + 1)}
        onExit={() => setStopped(true)}
      />
    </div>
  );
}
