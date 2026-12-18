import { useEffect, useRef, useState } from "react";
import {
  createDraftSession,
  type DraftSession,
  type DraftSessionState,
  type Schedule,
} from "../drafts/draftSession.ts";
import type { DraftStore } from "../drafts/draftStore.ts";
import { requestPersistence, type LocalDrafts } from "../drafts/localDrafts.ts";
import { t } from "../i18n/index.ts";

type Props = {
  store: DraftStore;
  local: LocalDrafts | null;
  taskSlotId: string;
  onDone: () => void;
  schedule?: Schedule;
  persistence?: () => Promise<"granted" | "denied" | "unavailable">;
};

const INITIAL: DraftSessionState = {
  status: "loading",
  text: "",
  expiresAt: null,
  conflict: null,
  deviceOnly: false,
};

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => w.length > 0).length;
}

function statusKey(s: DraftSessionState): string | null {
  switch (s.status) {
    case "ready":
      return null;
    case "saving_device":
      return "writing.status.saving";
    case "saved_device":
      return s.deviceOnly
        ? "writing.status.device_only"
        : "writing.status.saved_device";
    default:
      return `writing.status.${s.status}`;
  }
}

export function Writing({
  store,
  local,
  taskSlotId,
  onDone,
  schedule,
  persistence = requestPersistence,
}: Props) {
  const [state, setState] = useState<DraftSessionState>(
    local ? INITIAL : { ...INITIAL, status: "error" },
  );
  const [warn, setWarn] = useState(false);
  const session = useRef<DraftSession | null>(null);
  const editorShown = useRef(false);

  useEffect(() => {
    if (!local) return;
    let cancelled = false;
    const s = createDraftSession({
      store,
      local,
      taskSlotId,
      schedule,
      onChange: (next) => {
        if (!cancelled) setState(next);
      },
    });
    session.current = s;
    void (async () => {
      let p: "granted" | "denied" | "unavailable";
      try {
        p = await persistence();
      } catch {
        p = "unavailable";
      }
      if (cancelled) return;
      setWarn(p !== "granted");
      await s.start();
    })();
    return () => {
      cancelled = true;
      s.close();
      session.current = null;
    };
    // persistence and schedule are fixed for the life of the screen
  }, [store, local, taskSlotId]);

  const words = countWords(state.text);
  const key = statusKey(state);
  const st = state.status;
  const editable =
    st === "ready" ||
    st === "saving_device" ||
    st === "saved_device" ||
    st === "saved_cloud";
  if (editable) editorShown.current = true;
  // A write error after the editor was shown must not hide the learner's text (spec §10).
  const showEditor = editable || (st === "error" && editorShown.current);
  const canDone = words >= 3 && st === "saved_cloud" && !state.deviceOnly;

  return (
    <section className="card">
      <h1>{t("writing.title")}</h1>
      <p>{t("writing.instruction")}</p>
      {warn && (
        <p role="alert" data-testid="persistence-warning">
          {t("writing.persistence.warning")}
        </p>
      )}
      {showEditor && (
        <>
          <label htmlFor="writing-text">{t("writing.editor.label")}</label>
          <textarea
            id="writing-text"
            dir="ltr"
            lang="en"
            value={state.text}
            onChange={(e) => void session.current?.update(e.target.value)}
          />
          <p data-testid="word-count">
            {t("writing.wordCount")} <span dir="ltr">{words}</span>
          </p>
        </>
      )}
      {st === "conflict" && state.conflict && (
        <div>
          <div data-testid="conflict-device">
            <h2>{t("writing.conflict.device")}</h2>
            <pre dir="ltr" lang="en">
              {state.conflict.device}
            </pre>
            <button
              type="button"
              onClick={() => void session.current?.choose("device")}
            >
              {t("writing.conflict.chooseDevice")}
            </button>
          </div>
          <div data-testid="conflict-cloud">
            <h2>{t("writing.conflict.cloud")}</h2>
            <pre dir="ltr" lang="en">
              {state.conflict.cloud}
            </pre>
            <button
              type="button"
              onClick={() => void session.current?.choose("cloud")}
            >
              {t("writing.conflict.chooseCloud")}
            </button>
          </div>
        </div>
      )}
      {key && (
        <p role="status" data-testid="writing-status" data-status={st}>
          {t(key)}
        </p>
      )}
      <button
        type="button"
        disabled={!canDone}
        onClick={() => {
          session.current?.close();
          onDone();
        }}
      >
        {t("writing.done")}
      </button>
    </section>
  );
}
