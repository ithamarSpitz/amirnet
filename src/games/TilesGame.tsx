import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/index.ts";
import type { TilesItem } from "./gameItems.ts";
import { isIndexList, type MechanicProps } from "./gameSave.ts";

/** Indices into `item.letters`, in the order they sit in the word. */
export type TilesState = { placed: number[] };

export function parseTilesState(raw: unknown, item: TilesItem): TilesState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = (raw as Record<string, unknown>).placed;
  return isIndexList(p, item.letters.length) ? { placed: p } : null;
}

export function TilesGame({ item, initial, locked, revealed, onState, onCheck }: MechanicProps<TilesItem, TilesState>) {
  const [placed, setPlaced] = useState<number[]>(initial?.placed ?? []);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (initial !== null) return;
    }
    onState({ placed });
  }, [placed]);

  const frozen = locked || revealed;
  const pool = item.letters.map((_, i) => i).filter((i) => !placed.includes(i));
  const complete = placed.length === item.letters.length;

  return (
    <div className="game-tiles">
      <p>
        {t("games.tiles.cue")}{" "}
        <span lang="he" dir="rtl">
          {item.cue.gloss}
        </span>{" "}
        ({t("games.tiles.pos")} <span lang="en" dir="ltr">{item.cue.pos}</span>)
      </p>
      <h3>{t("games.tiles.line")}</h3>
      {revealed ? (
        <p className="game-line" lang="en" dir="ltr">
          {item.lemma}
        </p>
      ) : (
        <div className="game-line" lang="en" dir="ltr" role="group" aria-label={t("games.tiles.line")}>
          {placed.map((i) => (
            <button
              key={i}
              type="button"
              className="game-tile"
              disabled={frozen}
              aria-label={`${t("games.tiles.return")} ${item.letters[i]}`}
              onClick={() => setPlaced((p) => p.filter((x) => x !== i))}
            >
              {item.letters[i]}
            </button>
          ))}
        </div>
      )}
      {!revealed && (
        <>
          <h3>{t("games.tiles.pool")}</h3>
          <div className="game-pool" lang="en" dir="ltr" role="group" aria-label={t("games.tiles.pool")}>
            {pool.map((i) => (
              <button key={i} type="button" className="game-tile" disabled={frozen} onClick={() => setPlaced((p) => [...p, i])}>
                {item.letters[i]}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={locked || !complete}
            onClick={() => onCheck({ mechanic: "tiles", letters: placed.map((i) => item.letters[i] as string) })}
          >
            {t("games.check")}
          </button>
        </>
      )}
    </div>
  );
}
