import "../styles/screens.css";
import { useEffect, useRef, useState } from "react";
import type { SamplePack } from "../content/samplePack.ts";
import { evaluateGate } from "../core/gate.ts";
import { evaluateSense } from "../core/mastery.ts";
import { localDay } from "../core/time.ts";
import { routeToHash } from "../app/router.ts";
import { StoreError, type LearningStore } from "../data/learningStore.ts";
import { GameShell, type GameResult } from "../games/GameShell.tsx";
import { t } from "../i18n/index.ts";
import { attemptSeed } from "../games/shuffle.ts";
import { GamePlayer } from "../games/GamePlayer.tsx";
import type { GameItem, GameResult as GameCheck } from "../games/gameItems.ts";
import { gameItemsForTask, parseGameTask } from "../games/gameTasks.ts";
import { finishTask, recordAnswer, recordGameAnswer } from "../learning/attempt.ts";
import type { ClozeSense } from "../learning/generatedItems.ts";
import type { SenseOf } from "../learning/planToday.ts";
import { contentSenses } from "./Today.tsx";
import { loadSpellingAnalysis, makeSpellingNote, type PatternStatus } from "../learning/spellingPatterns.ts";
import { exerciseTexts, recordShown } from "../learning/shownSentences.ts";
import { exercisesForTask, sensesShownBy, type TaskExercise } from "../learning/taskExercises.ts";
import { parseSpellingTask } from "../learning/spellingPractice.ts";

type Props = {
  store: LearningStore;
  pack: SamplePack;
  /** Older packs (the sample pack) for tasks planned before the current pack existed. */
  fallbackPacks?: SamplePack[];
  taskId: string;
  /** Sense data for game tasks; defaults to every pack the app can show. */
  senseOf?: SenseOf;
  onDone(): void;
  /** Finishing the last task before the day's assessment goes straight to it. */
  onAssessment?(): void;
};

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; day: string; planId: string; items: TaskExercise[]; source: SamplePack; gameItems?: GameItem[] };

const NO_FALLBACK: SamplePack[] = [];

export function Play({ store, pack, fallbackPacks = NO_FALLBACK, taskId, senseOf, onDone, onAssessment }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [finishing, setFinishing] = useState<"idle" | "busy" | "error" | "done">("idle");
  const [unlocked, setUnlocked] = useState(false);
  const operationIds = useRef(new Map<string, string>());
  const taskFinished = useRef(false);
  const answeredHere = useRef(false);
  const [nextId, setNextId] = useState<string | null>(null);
  const [patterns, setPatterns] = useState<PatternStatus[] | null>(null);
  const [ruleSeen, setRuleSeen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    (async () => {
      const day = localDay(await store.serverNow());
      const plan = await store.getCurrentPlan();
      const task = plan?.tasks.find((x) => x.taskId === taskId);
      if (!plan || !task) return { status: "missing" } as const;
      const events = await store.listEvidenceEvents();
      const seen = await store.listSeenFamilies();
      const planAttempts = await store.listPlanAttempts(plan.id);
      const now = await store.serverNow();
      const none: TaskExercise[] = [];
      // A delayed check is playable only while it is due. Answered already (after a reload,
      // or carried to a later day) or not yet due: the answer stands and the task completes,
      // without spending the family meant for the next check.
      if (taskId.startsWith("check:")) {
        const senseId = taskId.slice("check:".length);
        const ev = evaluateSense(
          events.filter((e) => e.senseId === senseId),
          now,
        );
        const dueAt = ev.nextCheckEarliest;
        // One play per check per day: a delayed answer given today since the check fell due
        // (an aided one included, which mastery does not count) used today's check. A later
        // day's plan may offer it again; an unaided answer already moved the check forward.
        const answered =
          dueAt !== null &&
          events.some(
            (e) =>
              e.senseId === senseId &&
              e.phase === "delayed" &&
              e.submittedAt.getTime() >= dueAt.getTime() &&
              localDay(e.submittedAt) === day,
          );
        const due =
          ev.state === "delayed_due" &&
          dueAt !== null &&
          now.getTime() >= dueAt.getTime() &&
          !answered;
        if (!due) return { status: "ready", day, planId: plan.id, items: none, source: pack } as const;
      }
      const game = parseGameTask(taskId);
      if (game) {
        // Game words may come from any pack the app can show, not only the open ones.
        const lookup = senseOf ?? contentSenses();
        const senses = game.senseIds.map((id) => lookup(id));
        if (senses.some((x) => x === undefined)) return { status: "missing" } as const;
        const seed = attemptSeed(`${plan.id}:${taskId}`, taskId, 1, day);
        let gameItems = gameItemsForTask(taskId, senses as ClozeSense[], seed);
        if (gameItems.length === 0) return { status: "missing" } as const;
        // Items answered already in this plan are not offered again: the first answer stands.
        const slotPrefix = `${plan.id}:${taskId}|`;
        const answeredItems = new Set(
          planAttempts.filter((a) => a.taskSlotId.startsWith(slotPrefix)).map((a) => a.itemId),
        );
        gameItems = gameItems.filter((it) => !answeredItems.has(it.id));
        return { status: "ready", day, planId: plan.id, items: none, source: pack, gameItems } as const;
      }
      // Spelling words may come from any pack: read them all as one source.
      const packs = parseSpellingTask(taskId)
        ? [{ ...pack, senses: [pack, ...fallbackPacks].flatMap((p) => p.senses) }]
        : [pack, ...fallbackPacks];
      for (const source of packs) {
        let items = exercisesForTask(taskId, source.exercises, seen, source.senses);
        if (items.length === 0) continue;
        // After a reload, exercises already answered in this plan (any phase) are not offered
        // again: their first answer stands. A check answered in this plan is complete.
        const slotPrefix = `${plan.id}:${taskId}|`;
        const answeredBefore = planAttempts.filter((a) => a.taskSlotId.startsWith(slotPrefix));
        if (taskId.startsWith("check:") && answeredBefore.length > 0) items = [];
        else {
          const answeredItems = new Set(answeredBefore.map((a) => a.itemId));
          items = items.filter((it) => !answeredItems.has(it.exercise.id));
        }
        return { status: "ready", day, planId: plan.id, items, source } as const;
      }
      return { status: "missing" } as const;
    })().then(
      (l) => {
        if (!cancelled) setLoad(l);
      },
      () => {
        if (!cancelled) setLoad({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, taskId, senseOf, attempt]);

  /**
   * After a task answered in this session: when the next pending task is a recall of a word
   * this task just showed, offer the next unrelated pending task first. After a reload
   * nothing was answered here, so the planned order applies.
   */
  async function chooseNext(planId: string) {
    if (!answeredHere.current || load.status !== "ready") return;
    const plan = await store.getCurrentPlan();
    if (!plan || plan.id !== planId) return;
    const pending = plan.tasks
      .filter((x) => x.status === "pending" && x.taskId !== taskId)
      .sort((a, b) => a.position - b.position);
    const first = pending[0];
    if (!first) return;
    const src = load.source;
    const shown = sensesShownBy(taskId, src.exercises, src.senses);
    const exposes = (id: string, senseId: string) => id.startsWith("recall:") && id === `recall:${senseId}`;
    const blocked = (id: string) => shown.some((senseId) => exposes(id, senseId));
    if (!blocked(first.taskId)) return setNextId(null);
    const alt = pending.find((x) => {
      if (x.kind === "day_assessment") return false;
      if (blocked(x.taskId)) return false;
      const colon = x.taskId.indexOf(":");
      const senseOfTask = x.taskId.slice(colon + 1);
      return !(x.taskId.startsWith("recall:") && shown.includes(senseOfTask));
    });
    setNextId(alt ? alt.taskId : null);
  }

  async function complete(planId: string) {
    setFinishing("busy");
    try {
      if (!taskFinished.current) {
        await finishTask(store, planId, taskId);
        taskFinished.current = true;
      }
      await chooseNext(planId);
      const [unlocks, events, now] = await Promise.all([
        store.listUnlocks(),
        store.listEvidenceEvents(),
        store.serverNow(),
      ]);
      const senseResults: Record<string, ReturnType<typeof evaluateSense>> = {};
      for (const s of pack.senses) {
        const result = evaluateSense(
          events.filter((e) => e.senseId === s.id),
          now,
        );
        if (result.state !== "unseen") senseResults[s.id] = result;
      }
      const gate = evaluateGate({
        countryId: pack.countryId,
        mandatorySenseIds: pack.senses.map((s) => s.id),
        senseResults,
        conditions: { grammar: true, skills: true, story: true },
        unlockLog: unlocks,
      });
      if (gate.eligible && !gate.alreadyUnlocked) {
        await store.recordUnlock(pack.countryId);
        setUnlocked(true);
      }
      // The last task before the day's assessment: no completion message, straight to it.
      const after = await store.getCurrentPlan();
      if (after && after.id === planId && onAssessment) {
        const open = after.tasks.filter((x) => x.status === "pending");
        if (open.length > 0 && open.every((x) => x.kind === "day_assessment")) {
          onAssessment();
          return;
        }
      }
      setFinishing("done");
    } catch {
      setFinishing("error");
    }
  }

  // Spelling notes load after the task is shown; any failure leaves the task without notes.
  const readyPlan = load.status === "ready" ? load.planId : "";
  useEffect(() => {
    if (readyPlan === "") return;
    let cancelled = false;
    const lemmas = new Map([pack, ...fallbackPacks].flatMap((p) => p.senses).map((s) => [s.id, s.lemma]));
    loadSpellingAnalysis(store, (id) => lemmas.get(id)).then(
      (p) => {
        if (!cancelled) setPatterns(p);
      },
      () => {
        if (!cancelled) setPatterns(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, readyPlan]);

  const shownExercise = load.status === "ready" ? load.items[index]?.exercise : undefined;
  const shownPlan = load.status === "ready" ? load.planId : "";
  useEffect(() => {
    if (shownExercise) recordShown(shownPlan, exerciseTexts(shownExercise));
  }, [shownExercise?.id, shownPlan]);

  const allAnswered = load.status === "ready" && load.gameItems === undefined && index >= load.items.length;
  const planIdForEffect = load.status === "ready" ? load.planId : "";
  useEffect(() => {
    if (allAnswered && finishing === "idle") void complete(planIdForEffect);
  }, [allAnswered, finishing]);

  if (load.status === "loading") return <p role="status">{t("play.loading")}</p>;
  if (load.status === "missing") return <p role="alert">{t("play.missing")}</p>;
  if (load.status === "error") {
    return (
      <div role="alert">
        <p>{t("play.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("play.retry")}
        </button>
      </div>
    );
  }

  const { planId, items, day: loadDay } = load;
  // Slots include the plan, so the same task in two learning days never collides.
  const slotTask = `${planId}:${taskId}`;
  const current = items[index];

  if ((current === undefined && load.gameItems === undefined) || finishing !== "idle") {
    if (finishing === "done") {
      return (
        <section className="card scene">
          <p role="status" className="verdict">{t("play.complete")}</p>
          {unlocked && <p role="status">{t("play.unlocked")}</p>}
          {nextId !== null && <a href={routeToHash({ name: "play", taskId: nextId })}>{t("games.nextTask")}</a>}
          <button type="button" onClick={onDone}>
            {t("play.backToday")}
          </button>
        </section>
      );
    }
    if (finishing === "error") {
      return (
        <div role="alert">
          <p>{t("play.error")}</p>
          <button type="button" onClick={() => void complete(planId)}>
            {t("play.retry")}
          </button>
        </div>
      );
    }
    return <p role="status">{t("play.finishing")}</p>;
  }

  if (load.gameItems !== undefined) {
    async function onGameResult(item: GameItem, result: GameCheck) {
      answeredHere.current = true;
      // The sentence of an order item was shown; later clozes avoid it.
      if (item.mechanic === "order") recordShown(planId, [item.answer.join(" ")]);
      let operationId = operationIds.current.get(item.id);
      if (operationId === undefined) {
        operationId = crypto.randomUUID();
        operationIds.current.set(item.id, operationId);
      }
      try {
        await recordGameAnswer(store, { taskId: slotTask, attemptOrdinal: 1, item, result, operationId });
      } catch (e) {
        if (e instanceof StoreError && e.code === "already_answered") {
          setAttempt((n) => n + 1);
          return new Promise<void>(() => {});
        }
        throw e;
      }
    }
    return (
      <GamePlayer
        items={load.gameItems}
        countryId={pack.countryId}
        saveKey={slotTask}
        onResult={onGameResult}
        onFinish={() => void complete(planId)}
        onExit={onDone}
      />
    );
  }

  if (current === undefined) return <p role="status">{t("play.finishing")}</p>;
  const source = load.source;
  const spelling = parseSpellingTask(taskId);
  if (spelling?.kind === "practice" && !ruleSeen) {
    return (
      <section className="card scene">
        <button type="button" className="secondary" onClick={onDone}>
          {t("games.exit")}
        </button>
        <h2 lang="he" dir="rtl">
          {t(`spelling.rule.${spelling.category}.title`)}
        </h2>
        <p lang="he" dir="rtl">
          {t(`spelling.rule.${spelling.category}.body`)}
        </p>
        <button type="button" onClick={() => setRuleSeen(true)}>
          {t("spelling.rule.continue")}
        </button>
      </section>
    );
  }
  const glosses = new Map(source.senses.map((s) => [s.id, s.gloss]));

  async function onResult(r: GameResult) {
    if (current === undefined) return;
    answeredHere.current = true;
    let operationId = operationIds.current.get(current.exercise.id);
    if (operationId === undefined) {
      operationId = crypto.randomUUID();
      operationIds.current.set(current.exercise.id, operationId);
    }
    try {
      await recordAnswer(store, {
        taskId: slotTask,
        attemptOrdinal: 1,
        exercise: current.exercise,
        phase: current.phase,
        response: r.response,
        confidence: r.confidence,
        aided: r.aided,
        operationId,
      });
    } catch (e) {
      // Answered already (another tab, or before a reload): the first answer stands. Show no
      // feedback for this one; reload the task, which no longer offers the answered exercise.
      if (e instanceof StoreError && e.code === "already_answered") {
        setIndex(0);
        setAttempt((n) => n + 1);
        return new Promise<void>(() => {});
      }
      throw e;
    }
  }

  return (
    <GameShell
      key={current.exercise.id}
      exercise={current.exercise}
      askConfidence
      glossFor={(id) => glosses.get(id) ?? ""}
      shuffleSeed={attemptSeed(slotTask, current.exercise.id, 1, loadDay)}
      explanations={source.explanations[current.exercise.id] ?? null}
      eyebrow={t(`journal.country.${pack.countryId}`)}
      progress={t("games.progress")
        .replace("{n}", String(index + 1))
        .replace("{m}", String(items.length))}
      spellingNote={taskId.startsWith("transfer:") ? undefined : makeSpellingNote(patterns)}
      hints={spelling?.kind !== "transfer"}
      showCorrect={spelling !== null}
      feedbackRule={spelling?.kind === "practice" ? t(`spelling.rule.${spelling.category}.short`) : undefined}
      onResult={onResult}
      onFinish={() => setIndex((i) => i + 1)}
      onExit={onDone}
    />
  );
}

export default Play;
