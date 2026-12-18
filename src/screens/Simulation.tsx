import { useEffect, useState } from "react";
import { t } from "../i18n/index.ts";
import type { SimBank, SimQuestion, SimSection } from "../sim/bank.ts";
import { CORE_PLAN, canMoveOn, readinessDeviceOk } from "../sim/engine.ts";
import { formatRatio, type Ratio } from "../sim/report.ts";
import {
  createSimSession,
  type SimSession,
  type SimSessionState,
} from "../sim/simSession.ts";
import type { SimMode, SimStore } from "../sim/simStore.ts";

type Props = {
  store: SimStore;
  bank: SimBank | null;
  onDone: () => void;
  finePointer?: boolean;
};

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(`{${k}}`, String(v)),
    s,
  );

const typeLabel = (type: string) => t(`simulation.type.${type}`);

function defaultFinePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function")
    return false;
  return window.matchMedia("(pointer: fine)").matches;
}

function clockText(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function ratioText(key: string, r: Ratio | null): string {
  return fill(t(key), {
    value: formatRatio(r) ?? t("simulation.notMeasured"),
  });
}

export function Simulation({ store, bank, onDone, finePointer }: Props) {
  if (!bank) {
    return (
      <section>
        <h1>{t("simulation.title")}</h1>
        <p>{t("simulation.unavailable")}</p>
      </section>
    );
  }
  return (
    <Run
      store={store}
      bank={bank}
      onDone={onDone}
      finePointer={finePointer ?? defaultFinePointer()}
    />
  );
}

function Run({
  store,
  bank,
  onDone,
  finePointer,
}: {
  store: SimStore;
  bank: SimBank;
  onDone: () => void;
  finePointer: boolean;
}) {
  const [session, setSession] = useState<SimSession | null>(null);
  const [state, setState] = useState<SimSessionState | null>(null);
  const [clockShown, setClockShown] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setSession(null);
    setState(null);
    const s = createSimSession({ store, bank, finePointer });
    const unsubscribe = s.subscribe((next) => {
      if (!cancelled) setState(next);
    });
    void s.ready().then(() => {
      if (cancelled) return;
      setState(s.getState());
      setSession(s);
    });
    return () => {
      cancelled = true;
      unsubscribe();
      s.close();
    };
  }, [store, bank, finePointer]);

  useEffect(() => {
    if (!session) return;
    const reconcile = () => void session.reconcile();
    const onVisibility = () => {
      if (document.visibilityState === "visible") reconcile();
    };
    window.addEventListener("focus", reconcile);
    window.addEventListener("online", reconcile);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", reconcile);
      window.removeEventListener("online", reconcile);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session]);

  // Readiness is desktop only (spec §8): a run resumed without a fine pointer, for example
  // on a phone, is recorded as a device disqualification and stays practice.
  const needsDeviceMark =
    !!session &&
    state?.phase === "in_section" &&
    state.mode === "readiness" &&
    !finePointer &&
    !state.disqualified.includes("device");
  useEffect(() => {
    if (needsDeviceMark && session) session.disqualify("device").catch(() => {});
  }, [needsDeviceMark, session]);

  if (!session || !state) {
    return (
      <section>
        <h1>{t("simulation.title")}</h1>
        <p>{t("simulation.loading")}</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h1>{t("simulation.title")}</h1>
      {state.phase === "preflight" && (
        <Preflight session={session} finePointer={finePointer} />
      )}
      {state.phase === "no_inventory" && (
        <>
          <p role="status">{t("simulation.noInventory")}</p>
          <button type="button" onClick={onDone}>
            {t("simulation.done")}
          </button>
        </>
      )}
      {state.phase === "error" && (
        <>
          <p role="alert">{t("simulation.error")}</p>
          <button type="button" onClick={() => void session.abandon()}>
            {t("simulation.exit")}
          </button>
        </>
      )}
      {state.phase === "in_section" && state.section && (
        <InSection
          key={state.position}
          session={session}
          state={state}
          section={state.section}
          clockShown={clockShown}
          onToggleClock={() => setClockShown((v) => !v)}
        />
      )}
      {state.phase === "finished" && (
        <Finished state={state} bank={bank} onDone={onDone} />
      )}
    </section>
  );
}

function Preflight({
  session,
  finePointer,
}: {
  session: SimSession;
  finePointer: boolean;
}) {
  const [mode, setMode] = useState<SimMode>("practice");
  const [confirmed, setConfirmed] = useState(false);
  const totals = CORE_PLAN.reduce(
    (a, s) => ({
      questions: a.questions + s.questions,
      minutes: a.minutes + s.minutes,
    }),
    { questions: 0, minutes: 0 },
  );
  const readinessOk = readinessDeviceOk({
    confirmedDesktop: confirmed,
    finePointer,
  });
  const reason = !finePointer
    ? t("simulation.preflight.needDevice")
    : !confirmed
      ? t("simulation.preflight.needConfirm")
      : null;
  const effective: SimMode = mode === "readiness" && !readinessOk ? "practice" : mode;

  return (
    <div>
      <p>{fill(t("simulation.preflight.profile"), totals)}</p>
      <h2>{t("simulation.preflight.sections")}</h2>
      <ol>
        {CORE_PLAN.map((s) => (
          <li key={s.position}>
            {fill(t("simulation.preflight.section"), {
              n: s.position,
              type: typeLabel(s.type),
              questions: s.questions,
              minutes: s.minutes,
            })}
          </li>
        ))}
      </ol>
      <p>{t("simulation.preflight.instructions")}</p>
      <p>{t("simulation.preflight.difference")}</p>
      <fieldset>
        <legend>{t("simulation.preflight.mode")}</legend>
        <label>
          <input
            type="radio"
            name="sim-mode"
            checked={effective === "practice"}
            onChange={() => setMode("practice")}
          />
          {t("simulation.mode.practice")}
        </label>
        <label>
          <input
            type="radio"
            name="sim-mode"
            checked={effective === "readiness"}
            disabled={!readinessOk}
            onChange={() => setMode("readiness")}
          />
          {t("simulation.mode.readiness")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          {t("simulation.preflight.confirm")}
        </label>
        {reason && <p>{reason}</p>}
      </fieldset>
      <button type="button" onClick={() => void session.begin(effective)}>
        {t("simulation.start")}
      </button>
    </div>
  );
}

function InSection({
  session,
  state,
  section,
  clockShown,
  onToggleClock,
}: {
  session: SimSession;
  state: SimSessionState;
  section: SimSection;
  clockShown: boolean;
  onToggleClock: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [confirmExit, setConfirmExit] = useState(false);
  const questions = section.questions;
  const q = questions[index] as SimQuestion;
  const allAnswered = canMoveOn(
    questions.map((x) => x.id),
    state.answers,
  );
  const last = state.position >= CORE_PLAN.length;

  return (
    <div>
      <p>{fill(t("simulation.section.progress"), { n: state.position })}</p>
      <p>{typeLabel(section.type)}</p>
      <div>
        <button type="button" onClick={onToggleClock}>
          {clockShown ? t("simulation.clock.hide") : t("simulation.clock.show")}
        </button>
        {clockShown && (
          <p aria-label={t("simulation.clock.label")}>
            {clockText(state.remainingMs)}
          </p>
        )}
      </div>

      {state.paused ? (
        <div>
          <p role="status">{t("simulation.paused")}</p>
          <button type="button" onClick={() => void session.resume()}>
            {t("simulation.resume")}
          </button>
        </div>
      ) : (
        <>
          {section.passage && (
            <div dir="ltr" lang="en" aria-label={t("simulation.section.passage")}>
              {section.passage}
            </div>
          )}
          <nav aria-label={t("simulation.question.nav")}>
            {questions.map((x, i) => {
              const answered =
                state.answers[x.id] !== null && state.answers[x.id] !== undefined;
              const flagged = state.flagged[x.id] === true;
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-current={i === index ? "true" : undefined}
                  onClick={() => setIndex(i)}
                >
                  {fill(t("simulation.question.label"), { n: i + 1 })}
                  {answered ? ` ✓ ${t("simulation.question.answered")}` : ""}
                  {flagged ? ` ⚑ ${t("simulation.question.flagged")}` : ""}
                </button>
              );
            })}
          </nav>
          <fieldset key={q.id}>
            <legend>{fill(t("simulation.question.label"), { n: index + 1 })}</legend>
            <div dir="ltr" lang="en" data-testid="stem">
              {q.stem}
            </div>
            <div role="radiogroup" aria-label={t("simulation.options")}>
              {q.options.map((opt, i) => (
                <label key={i}>
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={state.answers[q.id] === i}
                    onChange={() => void session.answer(q.id, i)}
                  />
                  <span dir="ltr" lang="en">
                    {opt}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" onClick={() => void session.toggleFlag(q.id)}>
            {state.flagged[q.id] ? t("simulation.unflag") : t("simulation.flag")}
          </button>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            {t("simulation.previous")}
          </button>
          <button
            type="button"
            disabled={index >= questions.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            {t("simulation.next")}
          </button>
          {state.error && <p role="alert">{t("simulation.saveError")}</p>}
          <div>
            <button
              type="button"
              disabled={!allAnswered}
              onClick={() => void session.moveOn()}
            >
              {last ? t("simulation.finishLast") : t("simulation.moveOn")}
            </button>
            {!allAnswered && <p>{t("simulation.moveOn.blocked")}</p>}
          </div>
          <div>
            {state.mode === "readiness" && (
              <p>{t("simulation.pause.warnReadiness")}</p>
            )}
            <button type="button" onClick={() => void session.pause()}>
              {t("simulation.pause")}
            </button>
          </div>
        </>
      )}

      <div>
        {!confirmExit ? (
          <button type="button" onClick={() => setConfirmExit(true)}>
            {t("simulation.exit")}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => void session.abandon()}>
              {t("simulation.exit.confirm")}
            </button>
            <button type="button" onClick={() => setConfirmExit(false)}>
              {t("simulation.exit.cancel")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Finished({
  state,
  bank,
  onDone,
}: {
  state: SimSessionState;
  bank: SimBank;
  onDone: () => void;
}) {
  const report = state.report;
  const questions = new Map<string, SimQuestion>();
  for (const s of bank.sections)
    for (const q of s.questions) questions.set(q.id, q);

  return (
    <div>
      <h2>{t("simulation.finished.title")}</h2>
      {state.mode === "readiness" && report && (
        <div role="status">
          <p>
            {report.readinessValid
              ? t("simulation.verdict.valid")
              : t("simulation.verdict.invalid")}
          </p>
          {!report.readinessValid && (
            <ul>
              {state.disqualified.length > 0 ? (
                state.disqualified.map((r) => (
                  <li key={r}>{t(`simulation.reason.${r}`)}</li>
                ))
              ) : (
                <li>{t("simulation.reason.other")}</li>
              )}
            </ul>
          )}
        </div>
      )}
      {report && (
        <>
          <h3>{t("simulation.finished.sections")}</h3>
          <ul>
            {report.sections.map((s) => (
              <li key={s.position}>
                <p>
                  {fill(t("simulation.finished.sectionRow"), {
                    n: s.position,
                    type: typeLabel(s.type),
                    level: s.level,
                  })}
                </p>
                <p>{ratioText("simulation.ratio.branching", s.branching)}</p>
                <p>{ratioText("simulation.ratio.conditional", s.conditional)}</p>
              </li>
            ))}
          </ul>
          <h3>{t("simulation.finished.byTypeLevel")}</h3>
          <ul>
            {report.byTypeLevel.map((s) => (
              <li key={`${s.type}|${s.level}`}>
                <p>
                  {fill(t("simulation.finished.row"), {
                    type: typeLabel(s.type),
                    level: s.level,
                  })}
                </p>
                <p>{ratioText("simulation.ratio.branching", s.branching)}</p>
                <p>{ratioText("simulation.ratio.conditional", s.conditional)}</p>
              </li>
            ))}
          </ul>
          <h3>{t("simulation.finished.wrong")}</h3>
          {report.wrongItems.length === 0 && (
            <p>{t("simulation.finished.noWrong")}</p>
          )}
          <ul>
            {report.wrongItems.map((w) => {
              const q = questions.get(w.questionId);
              if (!q) return null;
              const explanation = bank.explanations[w.questionId];
              return (
                <li key={w.questionId}>
                  <div dir="ltr" lang="en">
                    {q.stem}
                  </div>
                  <p>
                    {w.chosen === null
                      ? t("simulation.item.unanswered")
                      : t("simulation.item.chosen").replace("{option}", "")}
                    {w.chosen !== null && (
                      <span dir="ltr" lang="en">
                        {q.options[w.chosen]}
                      </span>
                    )}
                  </p>
                  <p>
                    {t("simulation.item.right").replace("{option}", "")}
                    <span dir="ltr" lang="en">
                      {q.options[w.answer]}
                    </span>
                  </p>
                  {explanation && (
                    <p>
                      {t("simulation.item.explanation")}: {explanation}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <button type="button" onClick={onDone}>
        {t("simulation.done")}
      </button>
    </div>
  );
}
