import { useEffect, useRef, useState } from "react";
import type { Confidence } from "../core/fsrs";
import { grade } from "../core/grading.ts";
import type { Exercise, Response } from "../content/exercise";
import { t } from "../i18n/index.ts";
import { classifySpelling, type SpellingDiagnosis } from "../learning/spelling.ts";
import "../styles/screens.css";
import { Archive, Cafe, Suitcase, WordFactory } from "./templates.tsx";

export type GameResult = {
  response: Response;
  outcome: "correct" | "incorrect";
  confidence: Confidence | null;
  aided: boolean;
};

export type GameShellProps = {
  exercise: Exercise;
  askConfidence: boolean;
  glossFor(senseId: string): string;
  explanations: string[] | null;
  onResult(r: GameResult): Promise<void>;
  onFinish(): void;
  onExit(): void;
  /** Start by saving this already-given answer (resume after a reload); shows retry on failure. */
  resume?: GameResult;
  /** Identifies the attempt; choice options are shown shuffled by it. Absent: original order. */
  shuffleSeed?: string;
  /** Text for a wrong typed recall answer's spelling diagnosis, or null for none. */
  spellingNote?(exercise: Exercise, diagnosis: SpellingDiagnosis): string | null;
  /** Show the hint button (default true); a transfer task offers no hint. */
  hints?: boolean;
  /** Show the correct spelling in the feedback after an incorrect typed answer. */
  showCorrect?: boolean;
  /** A rule shown in the feedback of every answer (spelling practice). */
  feedbackRule?: string;
  /** Journal scene header: the country name, and a progress text such as "2 of 5". */
  eyebrow?: string;
  progress?: string;
};

type Step = "instructions" | "answer" | "confidence" | "saving" | "error" | "feedback";

const CONFIDENCE: Confidence[] = ["knew", "hesitated", "guessed"];

function Passage({ text, span }: { text: string; span: { start: number; end: number } | null }) {
  if (!span) return <blockquote lang="en" dir="ltr" className="en">{text}</blockquote>;
  return (
    <blockquote lang="en" dir="ltr">
      {text.slice(0, span.start)}
      <mark>{text.slice(span.start, span.end)}</mark>
      {text.slice(span.end)}
    </blockquote>
  );
}

export function GameShell(props: GameShellProps) {
  const { exercise, askConfidence, glossFor, explanations, onResult, onFinish, onExit, resume, shuffleSeed, spellingNote } = props;
  const hints = props.hints ?? true;
  const [step, setStep] = useState<Step>(resume ? "saving" : "instructions");
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<GameResult | null>(resume ?? null);
  const aided = useRef(false);
  const pending = useRef<{ response: Response; outcome: "correct" | "incorrect" } | null>(null);
  const answerAccepted = useRef(resume !== undefined);

  const inFlight = useRef(false);
  const resumed = useRef(false);

  async function save(r: GameResult) {
    if (inFlight.current) return;
    inFlight.current = true;
    setResult(r);
    setStep("saving");
    try {
      await onResult(r);
      setStep("feedback");
    } catch {
      setStep("error");
    } finally {
      inFlight.current = false;
    }
  }

  useEffect(() => {
    if (resume && !resumed.current) {
      resumed.current = true;
      void save(resume);
    }
  }, []);

  function onAnswer(response: Response) {
    // State updates do not disable the old DOM synchronously. A second click on a
    // detached option can therefore reach this handler before React paints the next
    // step; latch before doing any grading or saving so the first response wins.
    if (answerAccepted.current) return;
    answerAccepted.current = true;
    const graded = { response, outcome: grade(exercise, response) };
    if (askConfidence) {
      pending.current = graded;
      setStep("confidence");
    } else {
      void save({ ...graded, confidence: null, aided: aided.current });
    }
  }

  function showHint() {
    aided.current = true;
    setHint(glossFor(exercise.senseIds[0] ?? ""));
  }

  const viewProps = { disabled: false, onAnswer, glossFor, shuffleSeed };
  const { template } = exercise;
  let view = <p role="alert">{t("games.unsupported")}</p>;
  if (template === "suitcase" && exercise.kind === "match") view = <Suitcase exercise={exercise} {...viewProps} />;
  else if (template === "word_factory" && exercise.kind === "typed") view = <WordFactory exercise={exercise} {...viewProps} />;
  else if (template === "archive" && exercise.kind === "choice") view = <Archive exercise={exercise} {...viewProps} />;
  else if (template === "cafe" && exercise.kind === "choice") view = <Cafe exercise={exercise} {...viewProps} />;

  let explanation: string | null = null;
  if (result && explanations && result.response.kind === "choice") {
    explanation = explanations[result.response.index] ?? null;
  }

  let note: string | null = null;
  if (
    step === "feedback" &&
    result &&
    spellingNote &&
    result.outcome === "incorrect" &&
    exercise.kind === "typed" &&
    exercise.evidenceType === "recall" &&
    result.response.kind === "typed"
  ) {
    const diagnosis = classifySpelling(exercise.acceptedAnswers, result.response.text);
    if (diagnosis !== null) note = spellingNote(exercise, diagnosis);
  }

  return (
    <section className="card scene">
      <div className="scene-head">
        <button type="button" className="secondary" onClick={onExit}>
          {t("games.exit")}
        </button>
        {props.eyebrow !== undefined && <span className="eyebrow">{props.eyebrow}</span>}
        {props.progress !== undefined && <span className="progress-label">{props.progress}</span>}
      </div>

      {step === "instructions" && (
        <div>
          <h2>{t("games.instructions.title")}</h2>
          <p>{t(`games.instructions.${exercise.template}`)}</p>
          <button type="button" onClick={() => setStep("answer")}>
            {t("games.start")}
          </button>
        </div>
      )}

      {step === "answer" && (
        <div>
          {hints && (
            <button type="button" className="ghost" onClick={showHint}>
              {t("games.hint")}
            </button>
          )}
          {hints && hint !== null && (
            <p role="status" className="hint">
              {t("games.hint.label")} {hint}
            </p>
          )}
          {view}
        </div>
      )}

      {step === "confidence" && (
        <div role="group" aria-labelledby="games-confidence-q" className="confidence">
          <p id="games-confidence-q">{t("games.confidence.question")}</p>
          {CONFIDENCE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                const p = pending.current;
                if (p) void save({ ...p, confidence: c, aided: aided.current });
              }}
            >
              {t(`games.confidence.${c}`)}
            </button>
          ))}
        </div>
      )}

      {step === "saving" && <p role="status">{t("games.saving")}</p>}

      {step === "error" && result && (
        <div role="alert" className="feedback incorrect">
          <p>{t("games.error")}</p>
          <button type="button" onClick={() => void save(result)}>
            {t("games.retry")}
          </button>
        </div>
      )}

      {step === "feedback" && result && (
        <div className={`feedback ${result.outcome}`}>
          <p role="status" className="verdict">
            {result.outcome === "correct" ? t("games.feedback.correct") : t("games.feedback.incorrect")}
          </p>
          {explanation !== null && (
            <p lang="he" dir="rtl" className="explanation">
              {explanation}
            </p>
          )}
          {props.showCorrect &&
            result.outcome === "incorrect" &&
            exercise.kind === "typed" &&
            exercise.acceptedAnswers[0] !== undefined && (
              <p>
                {t("spelling.correct.label")}{" "}
                <span lang="en" dir="ltr">
                  {exercise.acceptedAnswers[0]}
                </span>
              </p>
            )}
          {props.feedbackRule !== undefined && (
            <p lang="he" dir="rtl">
              {props.feedbackRule}
            </p>
          )}
          {note !== null && (
            <p lang="he" dir="rtl">
              {note}
            </p>
          )}
          {exercise.kind === "choice" && exercise.template === "archive" && exercise.passage !== null && (
            <div>
              {exercise.evidence && <p>{t("games.feedback.evidence")}</p>}
              <Passage text={exercise.passage} span={exercise.evidence} />
            </div>
          )}
          <button type="button" onClick={onFinish}>
            {t("games.continue")}
          </button>
        </div>
      )}
    </section>
  );
}
