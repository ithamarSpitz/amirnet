import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  FIX_BODY_MAX,
  fixImageExtension,
  type FixKind,
  type FixMessage,
  type FixReportSummary,
  type FixStatus,
  type FixThread,
  type LearningStore,
} from "../data/learningStore.ts";
import { routeToHash, type FixView } from "../app/router.ts";
import { t } from "../i18n/index.ts";
import "../styles/fixes.css";

const STEPS: FixStatus[] = ["new", "explained", "proposed", "approved", "in_progress", "done"];
const ACCEPT = "image/png,image/jpeg,image/webp";
const THREAD_REFRESH_MS = 30_000;

type Props = {
  store: LearningStore;
  /** Called after anything that can change the unread count. */
  onChanged(): void;
  /** The view from the route (`#fixes`, `#fixes/new`, `#fixes/<id>`); the screen follows it. */
  view?: FixView;
};

/** Plain text in any language, never HTML. */
function Text({ children }: { children: string }) {
  return (
    <p className="fix-text" dir="auto">
      {children}
    </p>
  );
}

function StatusChip({ status }: { status: FixStatus }) {
  return <span className={`tag fix-chip fix-${status}`}>{t(`fixes.status.${status}`)}</span>;
}

/** An image picker with preview and remove; the chosen file is reported up. */
function ImagePicker({
  label,
  file,
  onFile,
}: {
  label: string;
  file: File | null;
  onFile(f: File | null): void;
}) {
  const [error, setError] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const uid = useId();
  const labelId = `${uid}-label`;
  const inputId = `${uid}-input`;
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    let u: string;
    try {
      u = URL.createObjectURL(file);
    } catch {
      setUrl(null);
      return;
    }
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="fix-picker">
      <span id={labelId} className="fix-picker-label">
        {label}
      </span>
      <div className="fix-file">
        <input
          ref={input}
          id={inputId}
          className="sr-only"
          type="file"
          aria-labelledby={labelId}
          accept={ACCEPT}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (!f) return;
            try {
              fixImageExtension(f);
            } catch {
              setError(true);
              return;
            }
            setError(false);
            onFile(f);
          }}
        />
        <label htmlFor={inputId} className="fix-file-button secondary">
          {t("fixes.file.choose")}
        </label>
        <span className={`fix-file-name${file ? "" : " muted"}`} dir="auto">
          {file ? file.name : t("fixes.file.none")}
        </span>
      </div>
      {error && <p role="alert">{t("fixes.image.invalid")}</p>}
      {file && (
        <div className="fix-preview">
          {url && <img src={url} alt={t("fixes.image.preview")} />}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onFile(null);
              setError(false);
            }}
          >
            {t("fixes.image.remove")}
          </button>
        </div>
      )}
    </div>
  );
}

/** A stored image, shown inline with a tap to open it full size. */
function StoredImage({ store, path }: { store: LearningStore; path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    store.fixImageUrl(path).then(
      (u) => live && setUrl(u),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [store, path]);
  if (failed) return <p className="muted">{t("fixes.image.loadError")}</p>;
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={t("fixes.image.open")}>
      <img className="fix-image" src={url} alt={t("fixes.image.alt")} />
    </a>
  );
}

function NewReport({
  store,
  onCancel,
  onSent,
}: {
  store: LearningStore;
  onCancel(): void;
  onSent(id: string): void;
}) {
  const [kind, setKind] = useState<FixKind>("bug");
  const [body, setBody] = useState("");
  const [shot, setShot] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (body.trim() === "" || state === "saving") return;
    setState("saving");
    try {
      const id = await store.submitFixReport({ kind, body, ...(shot ? { screenshot: shot } : {}) });
      onSent(id);
    } catch {
      setState("error");
    }
  };
  return (
    <form className="card fix-form" onSubmit={(e) => void send(e)}>
      <h2>{t("fixes.new")}</h2>
      <label>
        {t("fixes.form.kind")}
        <select value={kind} onChange={(e) => setKind(e.target.value as FixKind)}>
          <option value="bug">{t("fixes.kind.bug")}</option>
          <option value="suggestion">{t("fixes.kind.suggestion")}</option>
        </select>
      </label>
      <label>
        {t("fixes.form.body")}
        <textarea
          dir="auto"
          required
          rows={6}
          maxLength={FIX_BODY_MAX}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <p className="muted" aria-live="off">
        {body.length}/{FIX_BODY_MAX} {t("fixes.form.limit")}
      </p>
      <ImagePicker label={t("fixes.form.screenshot")} file={shot} onFile={setShot} />
      {state === "error" && <p role="alert">{t("fixes.form.error")}</p>}
      <div className="fix-actions">
        <button type="submit" disabled={body.trim() === "" || state === "saving"}>
          {state === "saving" ? t("fixes.form.sending") : t("fixes.form.send")}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          {t("fixes.form.cancel")}
        </button>
      </div>
    </form>
  );
}

function Message({ store, m }: { store: LearningStore; m: FixMessage }) {
  const team = m.author === "team";
  let text = m.body;
  if (m.kind === "approval") text = t("fixes.thread.approved");
  return (
    <li className={`fix-msg ${team ? "fix-team" : "fix-learner"}`}>
      <div className="eyebrow">
        {team ? t("fixes.thread.team") : t("fixes.thread.you")}
        {m.kind === "proposal" ? ` · ${t("fixes.thread.proposal")}` : ""}
      </div>
      {text !== "" && <Text>{text}</Text>}
      {m.imagePath && <StoredImage store={store} path={m.imagePath} />}
    </li>
  );
}

function Thread({
  store,
  id,
  onBack,
  onChanged,
}: {
  store: LearningStore;
  id: string;
  onBack(): void;
  onChanged(): void;
}) {
  const [thread, setThread] = useState<FixThread | null>(null);
  const [failed, setFailed] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const [composerKey, setComposerKey] = useState(0);
  const live = useRef(true);
  const currentThread = useRef<FixThread | null>(null);
  const reloadInFlight = useRef<Promise<void> | null>(null);
  /** A team message is on screen that markFixSeen has not yet confirmed. */
  const unseenShown = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const load = useCallback(async (background = false, waitForCurrent = false): Promise<void> => {
    const active = reloadInFlight.current;
    if (active) {
      if (!waitForCurrent) return active;
      await active;
      if (!live.current) return;
    }

    const reload = (async () => {
      try {
        const th = await store.getFixThread(id);
        if (!live.current) return;
        const previous = currentThread.current;
        const previousTeamMessages = new Set(
          previous?.messages.filter((message) => message.author === "team").map((message) => message.id) ?? [],
        );
        const hasNewTeamMessage =
          previous !== null &&
          th.messages.some((message) => message.author === "team" && !previousTeamMessages.has(message.id));
        currentThread.current = th;
        setThread(th);
        setFailed(false);

        if (!background || previous === null || hasNewTeamMessage) unseenShown.current = true;
        if (unseenShown.current) {
          try {
            await store.markFixSeen(id);
            unseenShown.current = false;
          } finally {
            onChanged();
          }
        }
      } catch {
        if (live.current && !background && currentThread.current === null) setFailed(true);
      }
    })();
    reloadInFlight.current = reload;
    try {
      await reload;
    } finally {
      if (reloadInFlight.current === reload) reloadInFlight.current = null;
    }
  }, [store, id, onChanged]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    const timer = window.setInterval(refresh, THREAD_REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  const act = async (fn: () => Promise<void>) => {
    if (sending) return;
    setSending(true);
    setError(false);
    try {
      await fn();
      if (!live.current) return;
      setText("");
      setImage(null);
      setCommenting(false);
      setComposerKey((k) => k + 1);
      await load(false, true);
    } catch {
      if (live.current) setError(true);
    } finally {
      if (live.current) setSending(false);
    }
  };

  if (failed && !thread) {
    return (
      <div role="alert">
        <p>{t("fixes.load.error")}</p>
        <button type="button" onClick={() => void load()}>
          {t("fixes.retry")}
        </button>
      </div>
    );
  }
  if (!thread) return <p role="status">{t("app.loading")}</p>;
  const { report, messages } = thread;
  const proposal = report.status === "proposed" ? [...messages].reverse().find((m) => m.kind === "proposal") : undefined;
  const step = STEPS.indexOf(report.status);
  const proposalForm = commenting && proposal !== undefined;
  const canSend = (text.trim() !== "" || image !== null) && !sending;

  return (
    <div className="fix-thread">
      <button type="button" className="ghost" onClick={onBack}>
        {t("fixes.thread.back")}
      </button>
      <div className="card">
        <div className="eyebrow">
          {t("fixes.thread.report")} · {t(`fixes.kind.${report.kind}`)}
        </div>
        <Text>{report.body}</Text>
        {report.screenshotPath && <StoredImage store={store} path={report.screenshotPath} />}
      </div>
      <ol className="fix-steps" aria-label={t("fixes.statusLine")}>
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={i <= step ? "on" : ""}>
            {t(`fixes.status.${s}`)}
          </li>
        ))}
      </ol>
      <ul className="fix-messages" aria-label={t("fixes.thread.messages")}>
        {messages
          .filter((m) => m.kind !== "status" || m.body !== "")
          .map((m) => (
            <Message key={m.id} store={store} m={m} />
          ))}
      </ul>
      {proposal && (
        <div className="card fix-proposal">
          <div className="fix-actions">
            <button type="button" disabled={sending} onClick={() => void act(() => store.approveFixProposal(id))}>
              {t("fixes.approve")}
            </button>
            <button type="button" className="secondary" onClick={() => setCommenting((c) => !c)}>
              {t("fixes.comment")}
            </button>
          </div>
          {proposalForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim() !== "") void act(() => store.addFixComment(id, text));
              }}
            >
              <label>
                {t("fixes.comment.label")}
                <textarea dir="auto" rows={3} maxLength={FIX_BODY_MAX} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <button type="submit" disabled={text.trim() === "" || sending}>
                {t("fixes.composer.send")}
              </button>
            </form>
          )}
        </div>
      )}
      {error && <p role="alert">{t("fixes.composer.error")}</p>}
      {!proposalForm && (
        <form
          key={composerKey}
          className="card fix-composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSend) void act(() => store.addFixComment(id, text, image ?? undefined));
          }}
        >
          <label>
            {t("fixes.composer.label")}
            <textarea dir="auto" rows={3} maxLength={FIX_BODY_MAX} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <ImagePicker label={t("fixes.image.attach")} file={image} onFile={setImage} />
          <button type="submit" disabled={!canSend}>
            {t("fixes.composer.send")}
          </button>
        </form>
      )}
    </div>
  );
}

export function Fixes({ store, onChanged, view: routeView }: Props) {
  const [view, setView] = useState<FixView>(routeView ?? { kind: "list" });
  const routeKey = routeView ? routeToHash({ name: "fixes", view: routeView }) : null;
  useEffect(() => {
    if (routeView) setView(routeView);
  }, [routeKey]);
  /** Every view has its own address, so Back and reload work. */
  const go = (v: FixView, replace = false) => {
    setView(v);
    const h = routeToHash({ name: "fixes", view: v });
    if (replace) window.location.replace(h);
    else window.location.hash = h;
  };
  const [reports, setReports] = useState<FixReportSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const listView = view.kind === "list";
  useEffect(() => {
    if (!listView) return;
    let live = true;
    store.listFixReports().then(
      (r) => {
        if (live) {
          setReports(r);
          setFailed(false);
        }
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [store, listView, attempt]);

  if (view.kind === "new") {
    return (
      <NewReport
        store={store}
        onCancel={() => go({ kind: "list" })}
        onSent={(id) => {
          onChanged();
          go({ kind: "thread", id }, true);
        }}
      />
    );
  }
  if (view.kind === "thread") {
    return <Thread key={view.id} store={store} id={view.id} onBack={() => go({ kind: "list" })} onChanged={onChanged} />;
  }
  return (
    <section className="fixes">
      <h1>{t("fixes.title")}</h1>
      <p className="muted">{t("fixes.intro")}</p>
      <button type="button" onClick={() => go({ kind: "new" })}>
        {t("fixes.new")}
      </button>
      {failed && !reports && (
        <div role="alert">
          <p>{t("fixes.load.error")}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            {t("fixes.retry")}
          </button>
        </div>
      )}
      {!failed && !reports && <p role="status">{t("app.loading")}</p>}
      {reports && reports.length === 0 && (
        <div className="card fix-empty">
          <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">
            <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M16 26l6 6 11-13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p>{t("fixes.empty")}</p>
        </div>
      )}
      {reports && reports.length > 0 && (
        <ul className="fix-list" aria-label={t("fixes.list")}>
          {reports.map((r) => (
            <li key={r.id}>
              <button type="button" className="card fix-item" onClick={() => go({ kind: "thread", id: r.id })}>
                <span className="fix-row">
                  <span className="tag">{t(`fixes.kind.${r.kind}`)}</span>
                  <StatusChip status={r.status} />
                  {r.unread && <span className="fix-dot">
                      <span className="sr-only">{t("fixes.unread")}</span>
                    </span>}
                </span>
                <span className="fix-preview-text" dir="auto">
                  {r.preview}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
