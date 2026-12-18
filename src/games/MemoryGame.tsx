import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/index.ts";
import type { MemoryItem } from "./gameItems.ts";
import type { MechanicProps } from "./gameSave.ts";

export type MemoryState = { matched: string[]; open: number[]; mismatches: number };

export function parseMemoryState(raw: unknown, item: MemoryItem): MemoryState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const s = raw as Record<string, unknown>;
  const ids = new Set(item.pairs.map((p) => p.senseId));
  if (
    !Array.isArray(s.matched) ||
    !s.matched.every((m) => typeof m === "string" && ids.has(m)) ||
    new Set(s.matched).size !== s.matched.length ||
    !Array.isArray(s.open) ||
    s.open.length > 2 ||
    !s.open.every((n) => Number.isInteger(n) && n >= 0 && n < item.cards.length) ||
    new Set(s.open).size !== s.open.length ||
    typeof s.mismatches !== "number" ||
    !Number.isInteger(s.mismatches) ||
    s.mismatches < 0
  ) {
    return null;
  }
  const matched = s.matched as string[];
  const open = s.open as number[];
  // Two open cards must be a mismatch; one open card must not be matched.
  if (open.some((i) => matched.includes((item.cards[i] as { senseId: string }).senseId))) return null;
  if (open.length === 2 && item.cards[open[0] as number]?.senseId === item.cards[open[1] as number]?.senseId) return null;
  return { matched, open, mismatches: s.mismatches };
}

export function MemoryGame({ item, initial, locked, onState, onCheck }: MechanicProps<MemoryItem, MemoryState>) {
  const [state, setState] = useState<MemoryState>(initial ?? { matched: [], open: [], mismatches: 0 });
  const first = useRef(true);
  const reported = useRef(false);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (initial === null) onState(state);
      return;
    }
    onState(state);
  }, [state]);

  const complete = state.matched.length === item.pairs.length;
  useEffect(() => {
    if (complete && !reported.current) {
      reported.current = true;
      onCheck({ mechanic: "memory", mismatches: state.mismatches });
    }
  }, [complete]);

  function flip(index: number) {
    if (locked || complete) return;
    setState((s) => {
      const card = item.cards[index];
      if (!card || s.matched.includes(card.senseId)) return s;
      let open = s.open;
      if (open.length === 2) open = []; // the mismatch turns back on the next action
      if (open.includes(index)) return { ...s, open };
      if (open.length === 0) return { ...s, open: [index] };
      const other = item.cards[open[0] as number];
      if (other && other.senseId === card.senseId) {
        return { ...s, matched: [...s.matched, card.senseId], open: [] };
      }
      return { ...s, open: [open[0] as number, index], mismatches: s.mismatches + 1 };
    });
  }

  return (
    <div className="game-memory">
      <p role="status">
        {t("games.memory.mismatches")} {state.mismatches}
      </p>
      <div className="game-cards">
        {item.cards.map((card, i) => {
          const pair = item.pairs.find((p) => p.senseId === card.senseId);
          const isMatched = state.matched.includes(card.senseId);
          const isOpen = isMatched || state.open.includes(i);
          const text = card.side === "en" ? pair?.english : pair?.hebrew;
          return (
            <button
              key={i}
              type="button"
              className={`game-card${isMatched ? " is-matched" : ""}${isOpen ? " is-open" : ""}`}
              disabled={locked || isMatched}
              aria-label={isOpen ? undefined : `${t("games.memory.card")} ${i + 1}`}
              onClick={() => flip(i)}
            >
              {isOpen ? (
                card.side === "en" ? (
                  <span lang="en" dir="ltr">{text}</span>
                ) : (
                  <span lang="he" dir="rtl">{text}</span>
                )
              ) : (
                <span aria-hidden="true">?</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
