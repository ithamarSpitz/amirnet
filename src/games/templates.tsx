import { useState } from "react";
import type {
  ChoiceExercise,
  Exercise,
  MatchExercise,
  Response,
  TypedExercise,
} from "../content/exercise";
import { t } from "../i18n/index.ts";
import "../styles/screens.css";
import { shuffledOrder } from "./shuffle.ts";

/** Optional fields of an exercise that shows a Hebrew cue (the gloss) above its prompt. */
export type Cued = { cue?: string; promptLang?: "en" | "he" };

function Prompt({ exercise }: { exercise: { prompt: string } & Cued }) {
  const he = exercise.promptLang === "he";
  return (
    <>
      {exercise.cue !== undefined && (
        <p lang="he" dir="rtl">
          {exercise.cue}
        </p>
      )}
      <p lang={he ? "he" : "en"} dir={he ? "rtl" : "ltr"} className={he ? undefined : "en prompt"}>
        {exercise.prompt}
      </p>
    </>
  );
}

export type TemplateProps<E extends Exercise = Exercise> = {
  exercise: E;
  disabled: boolean;
  onAnswer(response: Response): void;
  glossFor(senseId: string): string;
  /** Identifies the attempt; shuffles the displayed option order. Absent: original order. */
  shuffleSeed?: string;
};

export function Suitcase({ exercise, disabled, onAnswer, glossFor }: TemplateProps<MatchExercise>) {
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [word, setWord] = useState<string | null>(null);
  const [sense, setSense] = useState<string | null>(null);
  const usedSenses = new Set(Object.values(pairs));

  function choose(nextWord: string | null, nextSense: string | null) {
    if (nextWord !== null && nextSense !== null) {
      const next = { ...pairs, [nextWord]: nextSense };
      setPairs(next);
      setWord(null);
      setSense(null);
      if (Object.keys(next).length === exercise.pairs.length) {
        onAnswer({ kind: "match", pairs: next });
      }
    } else {
      setWord(nextWord);
      setSense(nextSense);
    }
  }

  return (
    <div>
      <section aria-label={t("games.match.words")} className="game-line">
        {exercise.pairs.map((p) => {
          const paired = p.english in pairs;
          return (
            <button
              key={p.english}
              type="button"
              disabled={disabled || paired}
              aria-pressed={word === p.english}
              onClick={() => choose(p.english, sense)}
            >
              <span lang="en" dir="ltr">
                {p.english}
              </span>
              {paired ? ` (${t("games.match.paired")})` : ""}
            </button>
          );
        })}
      </section>
      <section aria-label={t("games.match.glosses")} className="game-line">
        {exercise.pairs.map((p) => (
          <button
            key={p.senseId}
            type="button"
            disabled={disabled || usedSenses.has(p.senseId)}
            aria-pressed={sense === p.senseId}
            onClick={() => choose(word, p.senseId)}
          >
            {glossFor(p.senseId)}
            {usedSenses.has(p.senseId) ? ` (${t("games.match.paired")})` : ""}
          </button>
        ))}
      </section>
    </div>
  );
}

function ChoiceBody({ exercise, disabled, onAnswer, shuffleSeed }: TemplateProps<ChoiceExercise>) {
  // The seed identifies the attempt at mount. Parent state may advance its mutable
  // ordinal while this question is still mounted; that must not move an option that
  // is already under the learner's pointer.
  const [order] = useState(() =>
    shuffleSeed === undefined
      ? exercise.options.map((_, i) => i)
      : shuffledOrder(exercise.options.length, shuffleSeed),
  );
  return (
    <div>
      <Prompt exercise={exercise} />
      <ul className="options">
        {order.map((index) => {
          const option = exercise.options[index] as string;
          return (
            <li key={index}>
              <button
                type="button"
                className="option"
                lang="en"
                dir="ltr"
                disabled={disabled}
                onClick={() => onAnswer({ kind: "choice", index })}
              >
                {option}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Cafe(props: TemplateProps<ChoiceExercise>) {
  return <ChoiceBody {...props} />;
}

export function Archive(props: TemplateProps<ChoiceExercise>) {
  return (
    <div>
      {props.exercise.passage !== null && (
        <blockquote lang="en" dir="ltr" className="en">
          {props.exercise.passage}
        </blockquote>
      )}
      <ChoiceBody {...props} />
    </div>
  );
}

export function WordFactory({ exercise, disabled, onAnswer }: TemplateProps<TypedExercise>) {
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) onAnswer({ kind: "typed", text });
      }}
    >
      <Prompt exercise={exercise} />
      <label>
        {t("games.typed.label")}
        <input
          type="text"
          lang="en"
          dir="ltr"
          value={text}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <button type="submit" disabled={disabled}>
        {t("games.typed.submit")}
      </button>
    </form>
  );
}
