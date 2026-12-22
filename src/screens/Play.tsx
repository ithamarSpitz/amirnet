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
import { gameItemsForTask, parseGameTask, ruleTokenSense } from "../games/gameTasks.ts";
import type { GrammarRule } from "../content/grammar.ts";
import { familiesSeenBefore, grammarExercisesForTask, loadGrammarDays, parseGrammarTask } from "../learning/grammarTasks.ts";
import { finishTask, recordAnswer, recordGameAnswer } from "../learning/attempt.ts";
import type { ClozeSense } from "../learning/generatedItems.ts";
import { currentFocusStatuses, type SenseOf } from "../learning/planToday.ts";
import { contentItemKinds, contentSenses } from "./Today.tsx";
import { loadSpellingAnalysis, makeSpellingNote, type PatternStatus } from "../learning/spellingPatterns.ts";
import { exerciseTexts, recordShown } from "../learning/shownSentences.ts";
import { exercisesForTask, isSetTask, sensesShownBy, type TaskExercise } from "../learning/taskExercises.ts";
import {
  buildPracticeSet,
  PRACTICE_SET_SIZE,
  type PlannedPracticeQuestion,
  type PracticeAnswer,
  type PracticeQuestion,
  type PracticeSetResult,
  type PracticeSource,
} from "../learning/practiceSet.ts";
import type { Exercise } from "../content/exercise.ts";
import type { GenSense } from "../learning/generatedItems.ts";
import { parseSpellingTask } from "../learning/spellingPractice.ts";
import { MixedText } from "../i18n/MixedText.tsx";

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
  | { status: "ready"; day: string; planId: string; items: TaskExercise[]; source: SamplePack; gameItems?: GameItem[]; grammar?: { rule: GrammarRule; card: boolean } };

const NO_FALLBACK: SamplePack[] = [];

/** Games play alone; every other task is played inside the practice set. */
export function Play(props: Props) {
  if (props.taskId === "set" || isSetTask(props.taskId)) {
    return (
      <SetPlay
        store={props.store}
        pack={props.pack}
        fallbackPacks={props.fallbackPacks ?? NO_FALLBACK}
        onDone={props.onDone}
        onAssessment={props.onAssessment}
      />
    );
  }
  return <TaskPlay {...props} />;
}

function TaskPlay({ store, pack, fallbackPacks = NO_FALLBACK, taskId, senseOf, onDone, onAssessment }: Props) {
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
      const grammarTask = parseGrammarTask(taskId);
      if (grammarTask) {
        const owner = [pack, ...fallbackPacks].find((p) =>
          p.grammarRules?.some((r) => r.id === grammarTask.ruleId),
        );
        const rule = owner?.grammarRules?.find((r) => r.id === grammarTask.ruleId);
        if (!owner || !rule) return { status: "missing" } as const;
        const answeredBefore = planAttempts.filter((a) => a.taskSlotId.startsWith(`${plan.id}:${taskId}|`));
        const exercises = owner.grammarExercises ?? [];
        // A check uses a family never seen for the rule and is closed by any answer in this
        // plan; a lesson picks from the families seen before this plan, so a reload picks the
        // same items.
        const all =
          grammarTask.kind === "check"
            ? grammarExercisesForTask(taskId, exercises, seen)
            : grammarExercisesForTask(
                taskId,
                exercises,
                familiesSeenBefore(await loadGrammarDays(store), plan.id, rule.id),
              );
        if (all.length === 0 && answeredBefore.length === 0) return { status: "missing" } as const;
        const answeredItems = new Set(answeredBefore.map((a) => a.itemId));
        const items =
          grammarTask.kind === "check" && answeredBefore.length > 0
            ? []
            : all.filter((it) => !answeredItems.has(it.exercise.id));
        return {
          status: "ready",
          day,
          planId: plan.id,
          items,
          source: owner,
          grammar: { rule, card: grammarTask.kind !== "check" && answeredBefore.length === 0 },
        } as const;
      }
      const game = parseGameTask(taskId);
      if (game) {
        // Game words may come from any pack the app can show, not only the open ones.
        const lookup = senseOf ?? contentSenses();
        const rules = [pack, ...fallbackPacks].flatMap((p) => p.grammarRules ?? []);
        const senses = game.senseIds.map((id) => ruleTokenSense(id, rules) ?? lookup(id));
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
      const focusOf = taskId.startsWith("focus:")
        ? await currentFocusStatuses(store, contentItemKinds())
        : undefined;
      const packs = parseSpellingTask(taskId) || taskId.startsWith("focus:")
        ? [{ ...pack, senses: [pack, ...fallbackPacks].flatMap((p) => p.senses) }]
        : [pack, ...fallbackPacks];
      for (const source of packs) {
        let items = exercisesForTask(taskId, source.exercises, seen, source.senses, focusOf);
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
  const grammar = load.grammar;
  if (grammar?.card && !ruleSeen) {
    return (
      <section className="card scene">
        <button type="button" className="secondary" onClick={onDone}>
          {t("games.exit")}
        </button>
        <h2 lang="he" dir="rtl">
          <MixedText text={grammar.rule.title} />
        </h2>
        <p lang="he" dir="rtl">
          <MixedText text={grammar.rule.body} />
        </p>
        <p>{t("play.grammar.examples")}</p>
        <ul>
          {grammar.rule.examples.map((example) => (
            <li key={example} lang="en" dir="ltr">
              {example}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setRuleSeen(true)}>
          {t("play.grammar.continue")}
        </button>
      </section>
    );
  }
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
      spellingNote={taskId.startsWith("transfer:") || grammar ? undefined : makeSpellingNote(patterns)}
      hints={grammar ? false : spelling?.kind !== "transfer"}
      showCorrect={spelling !== null || grammar !== undefined}
      feedbackRule={
        grammar
          ? grammar.rule.title
          : spelling?.kind === "practice"
            ? t(`spelling.rule.${spelling.category}.short`)
            : undefined
      }
      onResult={onResult}
      onFinish={() => setIndex((i) => i + 1)}
      onExit={onDone}
    />
  );
}

// ---- Practice set (DEC-37 item 01) -------------------------------------------------

type SetProps = {
  store: LearningStore;
  pack: SamplePack;
  fallbackPacks: SamplePack[];
  onDone(): void;
  onAssessment?(): void;
};

type SetSession = {
  day: string;
  planId: string;
  questions: PlannedPracticeQuestion[];
  packOf: Map<string, SamplePack>;
  allSenses: GenSense[];
  today: GenSense[];
  studied: GenSense[];
  answers: PracticeAnswer[];
  /** Answers already given per slot, so a repeated helper, rewrite or filler gets a new ordinal. */
  ordinals: Map<string, number>;
  /** Plan set tasks not yet finished. */
  open: Set<string>;
};

type SetLoad =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; session: SetSession; result: PracticeSetResult; unlocked: boolean };

type SetView =
  | { mode: "question"; question: PracticeQuestion; n: number }
  | { mode: "ended"; correct: number; total: number; empty: boolean };

function kindOfItem(itemId: string, known: Map<string, Exercise["kind"]>): Exercise["kind"] {
  const k = known.get(itemId);
  if (k) return k;
  return /^gen:(recall|cloze|rewrite|spell)/.test(itemId) ? "typed" : "choice";
}

function buildResult(s: SetSession, continueAfterSetEnd: boolean): PracticeSetResult {
  return buildPracticeSet({
    questions: s.questions,
    currentHistory: s.answers,
    meaningCandidates: { today: s.today, studied: s.studied },
    continueAfterSetEnd,
  });
}

function SetPlay({ store, pack, fallbackPacks, onDone, onAssessment }: SetProps) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<SetLoad>({ status: "loading" });
  const [view, setView] = useState<SetView | null>(null);
  const [saveKey, setSaveKey] = useState(0);
  const [patterns, setPatterns] = useState<PatternStatus[] | null>(null);
  const operationIds = useRef(new Map<string, string>());
  const [unlocked, setUnlocked] = useState(false);
  const [rulesSeen, setRulesSeen] = useState<string[]>([]);

  /** Finish every plan task whose items are all answered or dropped; then check the unlock gate. */
  async function finishCompleted(s: SetSession, result: PracticeSetResult) {
    const finished = new Set([...result.done, ...result.dropped]);
    let any = false;
    for (const taskId of [...s.open]) {
      const own = s.questions.filter((q) => q.taskId === taskId);
      if (own.length === 0 || !own.every((q) => finished.has(q))) continue;
      await finishTask(store, s.planId, taskId);
      s.open.delete(taskId);
      any = true;
    }
    if (!any) return;
    const [unlocks, events, now] = await Promise.all([store.listUnlocks(), store.listEvidenceEvents(), store.serverNow()]);
    const senseResults: Record<string, ReturnType<typeof evaluateSense>> = {};
    for (const sense of pack.senses) {
      const r = evaluateSense(events.filter((e) => e.senseId === sense.id), now);
      if (r.state !== "unseen") senseResults[sense.id] = r;
    }
    const gate = evaluateGate({
      countryId: pack.countryId,
      mandatorySenseIds: pack.senses.map((x) => x.id),
      senseResults,
      conditions: { grammar: true, skills: true, story: true },
      unlockLog: unlocks,
    });
    if (gate.eligible && !gate.alreadyUnlocked) {
      await store.recordUnlock(pack.countryId);
      setUnlocked(true);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    (async (): Promise<SetLoad> => {
      const day = localDay(await store.serverNow());
      const plan = await store.getCurrentPlan();
      if (!plan) return { status: "missing" };
      const [events, seen, attempts, now] = await Promise.all([
        store.listEvidenceEvents(),
        store.listSeenFamilies(),
        store.listPlanAttempts(plan.id),
        store.serverNow(),
      ]);
      const planned = plan.tasks.filter((x) => isSetTask(x.taskId)).sort((a, b) => a.position - b.position);
      if (planned.length === 0) return { status: "missing" };
      const packs = [pack, ...fallbackPacks];
      const merged = { ...pack, senses: packs.flatMap((p) => p.senses) };
      // A same-day recall is not asked straight after a task that just showed its word.
      const tasks: typeof planned = [];
      const queue = [...planned];
      while (queue.length > 0) {
        const last = tasks[tasks.length - 1];
        const shown = last ? shownBy(last.taskId) : [];
        const at = queue.findIndex((x) => !(x.taskId.startsWith("recall:") && shown.includes(x.taskId.slice(7))));
        tasks.push(queue.splice(at === -1 ? 0 : at, 1)[0]!);
      }
      function shownBy(taskId: string): string[] {
        return packs.flatMap((p) => sensesShownBy(taskId, p.exercises, merged.senses));
      }
      const focusOf = planned.some((x) => x.taskId.startsWith("focus:"))
        ? await currentFocusStatuses(store, contentItemKinds())
        : undefined;
      const questions: PlannedPracticeQuestion[] = [];
      const packOf = new Map<string, SamplePack>();
      const open = new Set<string>();
      const finishNow: string[] = [];
      for (const task of tasks) {
        const prefix = `${plan.id}:${task.taskId}|`;
        const own = attempts.filter((a) => a.taskSlotId.startsWith(prefix));
        if (task.status === "pending") open.add(task.taskId);
        if (task.status === "done" && own.length === 0) continue;
        if (task.taskId.startsWith("check:")) {
          // A delayed check is playable only while due and unanswered; otherwise it completes.
          const ev = evaluateSense(events.filter((e) => e.senseId === task.taskId.slice(6)), now);
          const dueAt = ev.nextCheckEarliest;
          const answered =
            dueAt !== null &&
            events.some(
              (e) =>
                e.senseId === task.taskId.slice(6) &&
                e.phase === "delayed" &&
                e.submittedAt.getTime() >= dueAt.getTime() &&
                localDay(e.submittedAt) === day,
            );
          const due = ev.state === "delayed_due" && dueAt !== null && now.getTime() >= dueAt.getTime() && !answered;
          if (!due || own.length > 0) {
            if (task.status === "pending") finishNow.push(task.taskId);
            continue;
          }
        }
        const sources = parseSpellingTask(task.taskId) || task.taskId.startsWith("focus:") ? [merged] : packs;
        for (const source of sources) {
          const items = exercisesForTask(task.taskId, source.exercises, seen, source.senses, focusOf);
          if (items.length === 0) continue;
          for (const it of items) {
            questions.push({ taskId: task.taskId, exercise: it.exercise, phase: it.phase });
            if (source === merged) {
              const owner = packs.find((p) => p.exercises.some((e) => e.id === it.exercise.id));
              if (owner) packOf.set(it.exercise.id, owner);
            } else packOf.set(it.exercise.id, source);
          }
          break;
        }
      }
      for (const id of finishNow) {
        await finishTask(store, plan.id, id);
        open.delete(id);
      }

      const kinds = new Map<string, Exercise["kind"]>(packs.flatMap((p) => p.exercises).map((e) => [e.id, e.kind]));
      const ordinals = new Map<string, number>();
      const used = new Set<number>();
      const ordered = attempts
        .map((a, i) => ({ a, i }))
        .sort((x, y) => x.a.submittedAt.getTime() - y.a.submittedAt.getTime() || x.i - y.i);
      const answers: PracticeAnswer[] = [];
      for (const { a } of ordered) {
        if (!a.taskSlotId.startsWith(`${plan.id}:`)) continue;
        const rest = a.taskSlotId.slice(plan.id.length + 1);
        const bar = rest.indexOf("|");
        const task = bar === -1 ? rest : rest.slice(0, bar);
        if (task !== "set" && !isSetTask(task)) continue;
        ordinals.set(a.taskSlotId, (ordinals.get(a.taskSlotId) ?? 0) + 1);
        let source: PracticeSource = "planned";
        let taskId: string | undefined = task;
        if (task === "set") {
          const tag = rest.slice(bar + 1).split(":")[0] as PracticeSource;
          source = tag;
          taskId = undefined;
          if (tag === "replacement") {
            const at = questions.findIndex((q, qi) => !used.has(qi) && q.exercise.id === a.itemId);
            if (at >= 0) {
              used.add(at);
              taskId = questions[at]!.taskId;
            }
          }
        }
        answers.push({
          taskId,
          itemId: a.itemId,
          senseIds: a.senseIds,
          exerciseKind: kindOfItem(a.itemId, kinds),
          evidenceType: a.evidenceType,
          phase: a.phase,
          outcome: a.outcome,
          confidence: a.confidence,
          aided: a.aided,
          source,
        });
      }

      const byId = new Map<string, GenSense>(packs.flatMap((p) => p.senses).map((x) => [x.id, x]));
      const todayIds = [...new Set(questions.flatMap((q) => q.exercise.senseIds))];
      const today = todayIds.map((id) => byId.get(id)).filter((x): x is GenSense => x !== undefined);
      const studied = [...new Set(events.map((e) => e.senseId))]
        .filter((id) => !todayIds.includes(id))
        .map((id) => byId.get(id))
        .filter((x): x is GenSense => x !== undefined);
      const session: SetSession = {
        day, planId: plan.id, questions, packOf, allSenses: [...byId.values()], today, studied, answers, ordinals, open,
      };
      // Open tasks but nothing playable and nothing answered: the content is missing.
      if (questions.length === 0 && answers.length === 0 && open.size > 0) return { status: "missing" };
      const result = buildResult(session, true);
      await finishCompleted(session, result);
      return { status: "ready", session, result, unlocked: false };
    })().then(
      (l) => {
        if (cancelled) return;
        setLoad(l);
        if (l.status === "ready") {
          setView(
            l.result.nextQuestion
              ? { mode: "question", question: l.result.nextQuestion, n: l.result.positionNumber }
              : { mode: "ended", correct: 0, total: 0, empty: true },
          );
        }
      },
      () => {
        if (!cancelled) setLoad({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, pack, fallbackPacks, attempt]);

  const readyPlan = load.status === "ready" ? load.session.planId : "";
  useEffect(() => {
    if (readyPlan === "") return;
    let cancelled = false;
    const lemmas = new Map([pack, ...fallbackPacks].flatMap((p) => p.senses).map((x) => [x.id, x.lemma]));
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

  const shownExercise = view?.mode === "question" ? view.question.exercise : undefined;
  useEffect(() => {
    if (shownExercise && load.status === "ready") recordShown(load.session.planId, exerciseTexts(shownExercise));
  }, [shownExercise?.id, readyPlan]);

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
  const session = load.session;
  if (view === null) return <p role="status">{t("play.loading")}</p>;

  if (view.mode === "ended") {
    return (
      <section className="card scene">
        <p role="status" className="verdict">{t(view.empty ? "play.set.empty" : "play.set.done")}</p>
        {!view.empty && <span hidden>{t("play.complete")}</span>}
        {!view.empty && (
          <p>
            {t("play.set.score")
              .replace("{c}", String(view.correct))
              .replace("{n}", String(view.total))}
          </p>
        )}
        {unlocked && <p role="status">{t("play.unlocked")}</p>}
        <button type="button" onClick={onDone}>
          {t("play.backToday")}
        </button>
      </section>
    );
  }

  const q = view.question;
  const planned = q.source === "planned" || q.source === "replacement";
  const source = session.packOf.get(q.exercise.id) ?? pack;
  const glosses = new Map(session.allSenses.map((x) => [x.id, x.gloss]));
  const spelling = parseSpellingTask(q.taskId);
  const slotTask = planned ? `${session.planId}:${q.taskId}` : `${session.planId}:set`;
  const itemSlot = q.source === "planned" ? undefined : `${q.source}:${q.exercise.id}`;
  const slot = `${slotTask}|${itemSlot ?? q.exercise.id}`;

  if (spelling?.kind === "practice" && !rulesSeen.includes(spelling.category)) {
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
        <button type="button" onClick={() => setRulesSeen((r) => [...r, spelling.category])}>
          {t("spelling.rule.continue")}
        </button>
      </section>
    );
  }

  async function onResult(r: GameResult) {
    const ordinal = q.source === "planned" ? 1 : (session.ordinals.get(slot) ?? 0) + 1;
    const opKey = `${slot}#${ordinal}`;
    let operationId = operationIds.current.get(opKey);
    if (operationId === undefined) {
      operationId = crypto.randomUUID();
      operationIds.current.set(opKey, operationId);
    }
    const aided = r.aided || q.aided;
    let outcome: "correct" | "incorrect";
    try {
      ({ outcome } = await recordAnswer(store, {
        taskId: slotTask,
        itemSlot,
        attemptOrdinal: ordinal,
        exercise: q.exercise,
        phase: q.phase,
        response: r.response,
        confidence: r.confidence,
        aided,
        operationId,
      }));
    } catch (e) {
      // Answered already (another tab or before a reload): the first answer stands.
      if (e instanceof StoreError && e.code === "already_answered") {
        setAttempt((n) => n + 1);
        return new Promise<void>(() => {});
      }
      throw e;
    }
    // Keep the answer once; a retry after a failed task finish must not add it again.
    if (!session.answers.some((a) => (a as PracticeAnswer & { key?: string }).key === opKey)) {
      session.ordinals.set(slot, ordinal);
      const answer: PracticeAnswer & { key: string } = {
        key: opKey,
        taskId: planned ? q.taskId : undefined,
        itemId: q.exercise.id,
        senseIds: q.exercise.senseIds,
        exerciseKind: q.exercise.kind,
        evidenceType: q.exercise.evidenceType,
        phase: q.phase,
        outcome,
        confidence: r.confidence,
        aided,
        source: q.source,
      };
      session.answers.push(answer);
    }
    await finishCompleted(session, buildResult(session, false));
  }

  async function advance() {
    const result = buildResult(session, false);
    if (result.status === "question" && result.nextQuestion) {
      setSaveKey((n) => n + 1);
      setView({ mode: "question", question: result.nextQuestion, n: result.positionNumber });
      return;
    }
    // The last task before the day's assessment: straight to it.
    try {
      const after = await store.getCurrentPlan();
      if (after && after.id === session.planId && onAssessment) {
        const open = after.tasks.filter((x) => x.status === "pending");
        if (open.length > 0 && open.every((x) => x.kind === "day_assessment")) {
          onAssessment();
          return;
        }
      }
    } catch {
      // fall through to the summary
    }
    const total = session.answers.length === 0 ? 0 : ((session.answers.length - 1) % PRACTICE_SET_SIZE) + 1;
    const inSet = session.answers.slice(session.answers.length - total);
    setView({
      mode: "ended",
      correct: inSet.filter((a) => a.outcome === "correct").length,
      total,
      empty: total === 0,
    });
  }

  return (
    <GameShell
      key={`${saveKey}:${q.source}:${q.exercise.id}`}
      exercise={q.exercise}
      askConfidence
      glossFor={(id) => glosses.get(id) ?? ""}
      shuffleSeed={attemptSeed(slotTask, q.exercise.id, (session.ordinals.get(slot) ?? 0) + 1, session.day)}
      explanations={source.explanations[q.exercise.id] ?? null}
      eyebrow={t(`journal.country.${pack.countryId}`)}
      progress={t("play.set.progress")
        .replace("{n}", String(view.n))
        .replace("{m}", String(PRACTICE_SET_SIZE))}
      spellingNote={q.taskId.startsWith("transfer:") ? undefined : makeSpellingNote(patterns)}
      hints={q.source === "planned" && spelling?.kind !== "transfer"}
      showCorrect={spelling !== null}
      feedbackRule={spelling?.kind === "practice" ? t(`spelling.rule.${spelling.category}.short`) : undefined}
      onResult={onResult}
      onFinish={() => void advance()}
      onExit={onDone}
    />
  );
}

export default Play;
