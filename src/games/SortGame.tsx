import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/index.ts";
import type { SortItem } from "./gameItems.ts";
import type { MechanicProps } from "./gameSave.ts";

export type SortState = { placements: Record<string, string> };

export function parseSortState(raw: unknown, item: SortItem): SortState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = (raw as Record<string, unknown>).placements;
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const ids = new Set(item.words.map((w) => w.senseId));
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) {
    if (!ids.has(k) || typeof v !== "string" || !(item.bins as string[]).includes(v)) return null;
    out[k] = v;
  }
  return { placements: out };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Sentence({ sentence, word }: { sentence: string; word: string }) {
  const m = new RegExp(`(^|[^A-Za-z])(${escapeRegExp(word)})(?![A-Za-z])`, "i").exec(sentence);
  if (!m) return <span lang="en" dir="ltr">{sentence}</span>;
  const start = m.index + (m[1] ?? "").length;
  const end = start + (m[2] ?? "").length;
  return (
    <span lang="en" dir="ltr">
      {sentence.slice(0, start)}
      <mark>{sentence.slice(start, end)}</mark>
      {sentence.slice(end)}
    </span>
  );
}

export function SortGame({ item, initial, tryNo, retryFrom, locked, revealed, onState, onCheck }: MechanicProps<SortItem, SortState>) {
  const [placements, setPlacements] = useState<Record<string, string>>(() => {
    if (initial) return initial.placements;
    if (tryNo === 2 && retryFrom?.mechanic === "sort") {
      // Only the right ones stay; the wrong ones return for a second try.
      const keep: Record<string, string> = {};
      for (const w of item.words) {
        if (retryFrom.placements[w.senseId] === w.pos) keep[w.senseId] = w.pos;
      }
      return keep;
    }
    return {};
  });
  const [selected, setSelected] = useState<string | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (initial !== null) return;
    }
    onState({ placements });
  }, [placements]);

  const shown: Record<string, string> = revealed
    ? Object.fromEntries(item.words.map((w) => [w.senseId, w.pos]))
    : placements;
  const frozen = locked || revealed;
  const allPlaced = item.words.every((w) => placements[w.senseId] !== undefined);
  const unplaced = item.words.filter((w) => shown[w.senseId] === undefined);

  function place(bin: string) {
    if (frozen || selected === null) return;
    setPlacements((p) => ({ ...p, [selected]: bin }));
    setSelected(null);
  }

  const wordButton = (w: SortItem["words"][number], withSentence: boolean) => (
    <button
      key={w.senseId}
      type="button"
      className="game-word"
      aria-pressed={selected === w.senseId}
      disabled={frozen}
      onClick={() => setSelected((s) => (s === w.senseId ? null : w.senseId))}
    >
      {withSentence ? <Sentence sentence={w.sentence} word={w.english} /> : <span lang="en" dir="ltr">{w.english}</span>}
    </button>
  );

  return (
    <div className="game-sort">
      <h3>{t("games.sort.unplaced")}</h3>
      <div className="game-pool">{unplaced.map((w) => wordButton(w, true))}</div>
      <div className="game-bins">
        {item.bins.map((bin) => (
          <div key={bin} className="game-bin">
            <button type="button" disabled={frozen || selected === null} onClick={() => place(bin)}>
              {t(`games.pos.${bin}`)}
            </button>
            <div className="game-pool">
              {item.words.filter((w) => shown[w.senseId] === bin).map((w) => wordButton(w, false))}
            </div>
          </div>
        ))}
      </div>
      {!revealed && (
        <button type="button" disabled={locked || !allPlaced} onClick={() => onCheck({ mechanic: "sort", placements })}>
          {t("games.check")}
        </button>
      )}
    </div>
  );
}
