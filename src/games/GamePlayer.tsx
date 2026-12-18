import "../styles/screens.css";
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/index.ts";
import { MemoryGame, parseMemoryState } from "./MemoryGame.tsx";
import { OrderGame, parseOrderState } from "./OrderGame.tsx";
import { SortGame, parseSortState } from "./SortGame.tsx";
import { TilesGame, parseTilesState } from "./TilesGame.tsx";
import { gradeGame, type GameItem, type GameResult } from "./gameItems.ts";
import { readGameSave, removeGameSave, writeGameSave, type TryNo } from "./gameSave.ts";

export type GamePlayerProps = {
  items: GameItem[];
  countryId: string;
  saveKey: string;
  /** Rejects on a store error; the item counts only after it resolves. */
  onResult(item: GameItem, result: GameResult): Promise<void>;
  onFinish(): void;
  onExit(): void;
};

function missionText(mechanic: string, countryId: string): string {
  const specific = `games.mission.${mechanic}.${countryId}`;
  const text = t(specific);
  return text === `[[${specific}]]` ? t(`games.mission.${mechanic}.default`) : text;
}

/** A saved state that fits the item, or null. */
function resumeOf(saveKey: string, item: GameItem): { tryNo: TryNo; state: unknown } | null {
  const save = readGameSave(saveKey, item);
  if (!save) return null;
  let state: unknown = null;
  switch (item.mechanic) {
    case "memory": state = parseMemoryState(save.state, item); break;
    case "sort": state = parseSortState(save.state, item); break;
    case "order": state = parseOrderState(save.state, item); break;
    case "tiles": state = parseTilesState(save.state, item); break;
  }
  if (state === null) {
    removeGameSave(saveKey);
    return null;
  }
  return { tryNo: item.mechanic === "memory" ? 1 : save.tryNo, state };
}

type Status = "play" | "saving" | "error" | "feedback" | "end";

function ItemRun({ item, saveKey, onResult, onDone }: {
  item: GameItem;
  saveKey: string;
  onResult: GamePlayerProps["onResult"];
  onDone: () => void;
}) {
  const [resume] = useState(() => resumeOf(saveKey, item));
  const [tryNo, setTryNo] = useState<TryNo>(resume?.tryNo ?? 1);
  const [status, setStatus] = useState<Status>("play");
  const [first, setFirst] = useState<GameResult | null>(null);
  const [correct, setCorrect] = useState(false);
  const [run, setRun] = useState(0);
  const inFlight = useRef(false);
  // The resumed state applies to the first mount of the mechanic only.
  const [initial, setInitial] = useState<unknown>(resume?.state ?? null);

  async function save(r: GameResult) {
    if (inFlight.current) return;
    inFlight.current = true;
    setFirst(r);
    setStatus("saving");
    try {
      await onResult(item, r);
      removeGameSave(saveKey);
      setCorrect(gradeGame(item, r) === "correct");
      setStatus("feedback");
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }

  function onCheck(r: GameResult) {
    if (tryNo === 1) {
      void save(r);
    } else {
      setCorrect(gradeGame(item, r) === "correct");
      setStatus("end");
    }
  }

  function onState(s: unknown) {
    writeGameSave(saveKey, item, tryNo, s);
  }

  function tryAgain() {
    setTryNo(2);
    setInitial(null);
    setRun((n) => n + 1);
    setStatus("play");
  }

  const common = {
    tryNo,
    retryFrom: tryNo === 2 ? first : null,
    locked: status !== "play",
    revealed: status === "end" && !correct,
    onState,
    onCheck,
  };
  const key = `${run}`;
  let view;
  switch (item.mechanic) {
    case "memory":
      view = <MemoryGame key={key} item={item} initial={parseMemoryState(initial, item)} {...common} />;
      break;
    case "sort":
      view = <SortGame key={key} item={item} initial={parseSortState(initial, item)} {...common} />;
      break;
    case "order":
      view = <OrderGame key={key} item={item} initial={parseOrderState(initial, item)} {...common} />;
      break;
    case "tiles":
      view = <TilesGame key={key} item={item} initial={parseTilesState(initial, item)} {...common} />;
      break;
  }

  const canRetry = status === "feedback" && !correct && item.mechanic !== "memory";
  return (
    <div>
      {tryNo === 2 && status === "play" && <p role="status" className="hint">{t("games.try.second")}</p>}
      {view}
      {status === "saving" && <p role="status">{t("games.saving")}</p>}
      {status === "error" && first && (
        <div role="alert" className="feedback incorrect">
          <p>{t("games.error")}</p>
          <button type="button" onClick={() => void save(first)}>
            {t("games.retry")}
          </button>
        </div>
      )}
      {(status === "feedback" || status === "end") && (
        <div className={`feedback ${correct ? "correct" : "incorrect"}`}>
          <p role="status" className="verdict">{correct ? t("games.feedback.correct") : t("games.feedback.incorrect")}</p>
          {status === "end" && !correct && <p>{t("games.answer.label")}</p>}
          {canRetry ? (
            <button type="button" onClick={tryAgain}>
              {t("games.tryAgain")}
            </button>
          ) : (
            <button type="button" onClick={onDone}>
              {t("games.continue")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function GamePlayer({ items, countryId, saveKey, onResult, onFinish, onExit }: GamePlayerProps) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(() => {
    const firstItem = items[0];
    return firstItem !== undefined && resumeOf(saveKey, firstItem) !== null;
  });
  const finished = index >= items.length;
  const finishedRef = useRef(false);

  useEffect(() => {
    if (finished && !finishedRef.current) {
      finishedRef.current = true;
      removeGameSave(saveKey);
      onFinish();
    }
  }, [finished]);

  const item = items[index];

  function exit() {
    if (finished) removeGameSave(saveKey);
    onExit();
  }

  return (
    <section className="card scene">
      <div className="scene-head">
        <button type="button" className="secondary" onClick={exit}>
          {t("games.exit")}
        </button>
        <span className="eyebrow">{t(`journal.country.${countryId}`)}</span>
        {!finished && item && started && (
          <span className="progress-label">
            {t("games.progress").replace("{n}", String(index + 1)).replace("{m}", String(items.length))}
          </span>
        )}
      </div>
      {finished && <p role="status">{t("games.finish")}</p>}
      {!finished && item && !started && (
        <div className="mission">
          <h2>{t("games.instructions.title")}</h2>
          <p>{missionText(item.mechanic, countryId)}</p>
          <p>{t(`games.howto.${item.mechanic}`)}</p>
          <button type="button" onClick={() => setStarted(true)}>
            {t("games.start")}
          </button>
        </div>
      )}
      {!finished && item && started && (
        <ItemRun key={item.id} item={item} saveKey={saveKey} onResult={onResult} onDone={() => setIndex((i) => i + 1)} />
      )}
    </section>
  );
}
