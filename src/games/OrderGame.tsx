import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/index.ts";
import type { OrderItem } from "./gameItems.ts";
import { isIndexList, type MechanicProps } from "./gameSave.ts";

/** Indices into `item.tokens`, in the order they sit in the sentence line. */
export type OrderState = { placed: number[] };

export function parseOrderState(raw: unknown, item: OrderItem): OrderState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = (raw as Record<string, unknown>).placed;
  return isIndexList(p, item.tokens.length) ? { placed: p } : null;
}

export function OrderGame({ item, initial, locked, revealed, onState, onCheck }: MechanicProps<OrderItem, OrderState>) {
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
  const pool = item.tokens.map((_, i) => i).filter((i) => !placed.includes(i));
  const complete = placed.length === item.tokens.length;

  return (
    <div className="game-order">
      <h3>{t("games.order.line")}</h3>
      {revealed ? (
        <p className="game-line" lang="en" dir="ltr">
          {item.answer.join(" ")}
        </p>
      ) : (
        <div className="game-line" lang="en" dir="ltr" role="group" aria-label={t("games.order.line")}>
          <span className="game-fixed" aria-label={`${t("games.order.first")}: ${item.fixedFirst}`}>
            {item.fixedFirst}
          </span>
          {placed.map((i) => (
            <button key={i} type="button" className="game-tile" disabled={frozen} onClick={() => setPlaced((p) => p.filter((x) => x !== i))}>
              {item.tokens[i]}
            </button>
          ))}
          <span className="game-fixed" aria-label={`${t("games.order.last")}: ${item.fixedLast}`}>
            {item.fixedLast}
          </span>
        </div>
      )}
      {!revealed && (
        <>
          <h3>{t("games.order.pool")}</h3>
          <div className="game-pool" lang="en" dir="ltr" role="group" aria-label={t("games.order.pool")}>
            {pool.map((i) => (
              <button key={i} type="button" className="game-tile" disabled={frozen} onClick={() => setPlaced((p) => [...p, i])}>
                {item.tokens[i]}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={locked || !complete}
            onClick={() => onCheck({ mechanic: "order", tokens: placed.map((i) => item.tokens[i] as string) })}
          >
            {t("games.check")}
          </button>
        </>
      )}
    </div>
  );
}
