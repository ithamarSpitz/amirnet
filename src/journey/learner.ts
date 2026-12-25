// A scripted learner for the whole route (S20-T1). It drives the real learning modules and the
// real gate through the memory store with a controllable clock, doing what the screens do:
// Setup, placement (Diagnosis), then every learning day (Today -> Play sets, games, grammar,
// the day assessment). No network and no mocks of learning or gate logic.
//
// Screens are React components, so the loops of `Play.tsx` (practice set, game, grammar task)
// and `DayAssessment.tsx` are ported here step by step; everything they call is imported.

import { combinePacks } from "../App.tsx";
import type { Exercise, Response } from "../content/exercise.ts";
import { loadCountryPack } from "../content/countryPackSync.ts";
import { openCountries, ROUTE, type CountryId } from "../content/route.ts";
import type { SamplePack } from "../content/samplePack.ts";
import type { Confidence } from "../core/fsrs.ts";
import { evaluateGate } from "../core/gate.ts";
import { evaluateSense } from "../core/mastery.ts";
import { localDay } from "../core/time.ts";
import { createMemoryStore, type MemoryStore } from "../data/memoryStore.ts";
import type { SeenFamily, StoredPlan, StoredTask } from "../data/learningStore.ts";
import type { GameItem, GameResult } from "../games/gameItems.ts";
import { gameItemsForTask, parseGameTask, ruleTokenSense } from "../games/gameTasks.ts";
import { attemptSeed } from "../games/shuffle.ts";
import { finishTask, recordAnswer, recordGameAnswer } from "../learning/attempt.ts";
import { ASSESSMENT_CAP, ASSESSMENT_TASK_ID, buildDayAssessment, needsAssessment } from "../learning/dayAssessment.ts";
import { diagnosisItems, DIAGNOSIS_MIN_ITEMS, DIAGNOSIS_SKILLS } from "../learning/diagnosis.ts";
import { genCheck, type ClozeSense, type GenSense } from "../learning/generatedItems.ts";
import {
  familiesSeenBefore,
  grammarExercisesForTask,
  loadGrammarDays,
  parseGrammarTask,
  type GrammarSource,
} from "../learning/grammarTasks.ts";
import { currentFocusStatuses, planCurrent, type Playable } from "../learning/planToday.ts";
import {
  buildPracticeSet,
  completedPracticeTaskIds,
  plannedPracticeQuestions,
  PRACTICE_SET_SIZE,
  type PlannedPracticeQuestion,
  type PracticeAnswer,
  type PracticeQuestion,
  type PracticeSetResult,
  type PracticeSource,
} from "../learning/practiceSet.ts";
import { exerciseTexts, listShown, recordShown } from "../learning/shownSentences.ts";
import { parseSpellingTask } from "../learning/spellingPractice.ts";
import { loadSpellingAnalysis } from "../learning/spellingPatterns.ts";
import { exercisesForTask, isSetTask, packsPlayable, parseFocusTask, sensesShownBy } from "../learning/taskExercises.ts";
import { resumedItemKind } from "../learning/wordSkills.ts";
import { contentItemKinds, contentLemmas, contentSenses, contentShows } from "../screens/Today.tsx";

// ---- clock and random numbers ------------------------------------------------------

export type Clock = {
  now(): Date;
  /** Move forward by milliseconds. */
  tick(ms: number): void;
  set(d: Date): void;
};

const HOUR = 3_600_000;

export function createClock(start: Date): Clock {
  let t = start.getTime();
  return {
    now: () => new Date(t),
    tick: (ms) => {
      t += ms;
    },
    set: (d) => {
      t = d.getTime();
    },
  };
}

/** Mulberry32: a small seeded generator. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- violations --------------------------------------------------------------------

export type InvariantId =
  | "plan-content"
  | "practice-set"
  | "spelling-practice"
  | "grammar-lesson"
  | "grammar-check"
  | "assessment"
  | "route"
  | "reach-japan";

export type Violation = {
  invariant: InvariantId;
  seq: number;
  country: string;
  task: string;
  /** "day <seq> (<country>) <task>: <message>" */
  message: string;
};

export type DayLog = {
  seq: number;
  country: CountryId;
  localDay: string;
  taskIds: string[];
  answers: number;
  ms: number;
};

export type Learner = {
  store: MemoryStore;
  clock: Clock;
  rng: () => number;
  log: DayLog[];
  violations: Violation[];
  /** Full learning days run in each country. */
  daysIn: Record<CountryId, number>;
  /** Countries unlocked so far, with the learning day on which the gate passed. */
  transitions: { from: CountryId; to: CountryId | null; seq: number }[];
  /** A country opened since the last plan: the next plan must carry its senses. */
  justOpened: CountryId | null;
  /** First learning day (seq) of each country. */
  firstSeq: Partial<Record<CountryId, number>>;
  glessonSeen: Partial<Record<CountryId, boolean>>;
  /** Open episodes of a spelling pattern that is `supported`, for the practice invariant. */
  supported: Map<string, { at: number; checked: boolean }>;
  /** Learning-day plans (task ids) by seq. */
  plansBySeq: Map<number, string[]>;
  /** Practice sets (answers) seen, for reports. */
  sets: { seq: number; total: number; ids: string[] }[];
  /** Typed answers answered with the deliberate error pattern. */
  forcedSpelling: { remainingToday: number };
};

function record(L: Learner, invariant: InvariantId, seq: number, country: string, task: string, text: string): void {
  L.violations.push({ invariant, seq, country, task, message: `day ${seq} (${country}) ${task}: ${text}` });
}

// ---- wiring (the same as App.tsx / Today.tsx) --------------------------------------

type Loaded = Partial<Record<CountryId, SamplePack>>;
let loadedCache: Loaded | null = null;

function loadedPacks(): Loaded {
  if (loadedCache) return loadedCache;
  const includePending = import.meta.env.VITE_SHOW_PENDING_CONTENT === "true";
  const result: Loaded = {};
  for (const id of ROUTE) {
    const loaded = loadCountryPack(id, { includePending });
    if (loaded) result[id] = loaded;
  }
  loadedCache = result;
  return result;
}

export type Wiring = {
  open: CountryId[];
  current: CountryId;
  pack: SamplePack;
  fallbackPacks: SamplePack[];
  packs: SamplePack[];
  senseIds: string[];
  grammar: GrammarSource;
  playable: Playable;
};

/** What the shell computes from the unlock log (see `SignedIn` in App.tsx). */
export async function wire(store: MemoryStore): Promise<Wiring> {
  const loaded = loadedPacks();
  const open = openCountries(await store.listUnlocks());
  const current = open[open.length - 1] ?? ROUTE[0];
  const openPacks = open.map((id) => loaded[id]).filter((p): p is SamplePack => p !== undefined);
  const pack = combinePacks(openPacks, open[0] ?? ROUTE[0]);
  const fallbackPacks: SamplePack[] = [];
  const grammar: GrammarSource = {
    current: loaded[current]?.grammarRules ?? [],
    rules: pack.grammarRules ?? [],
    exercises: pack.grammarExercises ?? [],
  };
  const packs = [pack, ...fallbackPacks];
  const playable: Playable = (taskId, seen) => packsPlayable(packs, taskId, seen);
  return { open, current, pack, fallbackPacks, packs, senseIds: pack.senses.map((s) => s.id), grammar, playable };
}

// ---- answering ---------------------------------------------------------------------

type Answer = { response: Response; confidence: Confidence | null; aided: boolean; wrong: boolean };

const DOUBLED = /([a-z])\1/;

/** A plausible misspelling: a doubled or a dropped letter (never equal to the answer). */
export function misspell(word: string, rng: () => number, dropDouble = false): string {
  const w = word;
  const m = DOUBLED.exec(w.toLowerCase());
  if (m && (dropDouble || rng() < 0.5)) return w.slice(0, m.index) + w.slice(m.index + 1);
  const letters = [...w].map((c, i) => ({ c, i })).filter((x) => /[a-z]/i.test(x.c));
  if (letters.length < 3) return `${w}x`;
  // Keep the first letter: the learner is shown it.
  const pick = letters[1 + Math.floor(rng() * (letters.length - 1))] as { c: string; i: number };
  return rng() < 0.5 ? w.slice(0, pick.i) + pick.c + w.slice(pick.i) : w.slice(0, pick.i) + w.slice(pick.i + 1);
}

/** The scripted learner's answer: mostly right, 1 in 6 typed answers misspelt, 1 in 8 choices wrong. */
export function answerFor(L: Learner, ex: Exercise): Answer {
  const rng = L.rng;
  const wrongConfidence = (): Confidence => (rng() < 0.5 ? "guessed" : "hesitated");
  const rightConfidence = (): Confidence => (rng() < 0.9 ? "knew" : "hesitated");
  if (ex.kind === "choice") {
    const wrong = rng() < 1 / 8;
    let index = ex.correctIndex;
    if (wrong) {
      const others = ex.options.map((_, i) => i).filter((i) => i !== ex.correctIndex);
      index = others[Math.floor(rng() * others.length)] ?? ex.correctIndex;
    }
    return { response: { kind: "choice", index }, confidence: wrong ? wrongConfidence() : rightConfidence(), aided: false, wrong };
  }
  if (ex.kind === "match") {
    const pairs = Object.fromEntries(ex.pairs.map((p) => [p.english, p.senseId]));
    const wrong = rng() < 1 / 8 && ex.pairs.length >= 2;
    if (wrong) {
      const [a, b] = [ex.pairs[0], ex.pairs[1]];
      if (a && b) {
        pairs[a.english] = b.senseId;
        pairs[b.english] = a.senseId;
      }
    }
    return { response: { kind: "match", pairs }, confidence: wrong ? wrongConfidence() : rightConfidence(), aided: false, wrong };
  }
  const right = ex.acceptedAnswers[0] ?? "";
  // The deliberate pattern: a dropped doubled letter in a studied word's typed recall.
  const forced =
    L.forcedSpelling.remainingToday > 0 &&
    ex.evidenceType === "recall" &&
    !ex.senseIds.some((s) => s.startsWith("rule:")) &&
    DOUBLED.test(right.toLowerCase());
  const wrong = forced || rng() < 1 / 6;
  if (forced) L.forcedSpelling.remainingToday -= 1;
  const text = wrong ? misspell(right, rng, forced) : right;
  const stillRight = ex.acceptedAnswers.some((a) => a.trim().toLowerCase() === text.trim().toLowerCase());
  return {
    response: { kind: "typed", text },
    confidence: wrong && !stillRight ? wrongConfidence() : rightConfidence(),
    aided: false,
    wrong: wrong && !stillRight,
  };
}

function gameResultFor(L: Learner, item: GameItem): GameResult {
  const wrong = L.rng() < 1 / 8;
  switch (item.mechanic) {
    case "memory":
      return { mechanic: "memory", mismatches: wrong ? item.pairs.length + 1 : 0 };
    case "sort":
      return {
        mechanic: "sort",
        placements: Object.fromEntries(item.words.map((w, i) => [w.senseId, wrong && i === 0 ? "none" : w.pos])),
      };
    case "order":
      return { mechanic: "order", tokens: wrong ? [...item.answer.slice(1, -1)].reverse() : item.answer.slice(1, -1) };
    case "tiles":
      return { mechanic: "tiles", letters: wrong ? [...item.lemma].reverse() : [...item.lemma] };
  }
}

function pause(L: Learner, ms = 1500): void {
  L.clock.tick(ms);
}

// ---- gate (Play.complete / finishCompleted) -----------------------------------------

/** Evaluate the gate for the current country as Play does after a task; record an unlock. */
export async function checkGate(L: Learner, seq: number): Promise<void> {
  const w = await wire(L.store);
  const [unlocks, events, now] = await Promise.all([L.store.listUnlocks(), L.store.listEvidenceEvents(), L.store.serverNow()]);
  const senseResults: Record<string, ReturnType<typeof evaluateSense>> = {};
  const bySense = new Map<string, typeof events>();
  for (const e of events) (bySense.get(e.senseId) ?? bySense.set(e.senseId, []).get(e.senseId)!).push(e);
  for (const s of w.pack.senses) {
    const own = bySense.get(s.id);
    if (!own) continue;
    const result = evaluateSense(own, now);
    if (result.state !== "unseen") senseResults[s.id] = result;
  }
  const gate = evaluateGate({
    countryId: w.pack.countryId,
    mandatorySenseIds: w.pack.senses.map((s) => s.id),
    senseResults,
    conditions: { grammar: true, skills: true, story: true },
    unlockLog: unlocks,
  });
  if (!gate.eligible || gate.alreadyUnlocked) return;
  const from = w.current;
  const at = ROUTE.indexOf(from);
  // The route moves forward one country at a time, from the country that is current.
  if (w.pack.countryId !== from) record(L, "route", seq, from, "unlock", `gate was evaluated for ${w.pack.countryId}, current is ${from}`);
  await L.store.recordUnlock(w.pack.countryId);
  const to = ROUTE[at + 1] ?? null;
  L.transitions.push({ from, to, seq });
  const after = openCountries(await L.store.listUnlocks());
  const expected = ROUTE.slice(0, Math.min(at + 2, ROUTE.length));
  if (after.join() !== expected.join()) {
    record(L, "route", seq, from, "unlock", `open countries ${after.join(",")} but expected ${expected.join(",")}`);
  }
  if (to) L.justOpened = to;
}

// ---- setup and placement -----------------------------------------------------------

/** Setup as a new learner fills it in (Setup.tsx). */
export async function setup(L: Learner): Promise<void> {
  await L.store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
}

/**
 * Placement as a learner who knows few words (Diagnosis.tsx): the first item of each family of
 * the open pack, in order, until every skill has the minimum answered. About 1 in 5 correct.
 */
export async function placement(L: Learner): Promise<void> {
  const w = await wire(L.store);
  const items = diagnosisItems(w.pack.exercises);
  const counts = new Map<string, number>();
  for (const ex of items) {
    if (DIAGNOSIS_SKILLS.every((s) => (counts.get(s) ?? 0) >= DIAGNOSIS_MIN_ITEMS)) break;
    if ((counts.get(ex.skill) ?? 0) >= DIAGNOSIS_MIN_ITEMS) continue;
    counts.set(ex.skill, (counts.get(ex.skill) ?? 0) + 1);
    const known = L.rng() < 0.2;
    let response: Response;
    if (known) response = answerFor(L, ex).response;
    else if (ex.kind === "choice") response = { kind: "choice", index: (ex.correctIndex + 1) % ex.options.length };
    else if (ex.kind === "match") response = { kind: "match", pairs: {} };
    else response = { kind: "typed", text: "" };
    await recordAnswer(L.store, {
      taskId: "diagnosis",
      attemptOrdinal: 1,
      exercise: ex,
      phase: "practice",
      response,
      confidence: known ? "knew" : "guessed",
      aided: false,
      operationId: crypto.randomUUID(),
    });
    pause(L, 4000);
  }
}

// ---- plan checks -------------------------------------------------------------------

function senseExists(w: Wiring, id: string): boolean {
  return w.packs.some((p) => p.senses.some((s) => s.id === id));
}

/** Why a planned task cannot be played with the shown content, or null. */
export async function taskProblem(L: Learner, w: Wiring, task: StoredTask, planId: string, seen: SeenFamily[]): Promise<string | null> {
  const id = task.taskId;
  if (id === ASSESSMENT_TASK_ID) return null;
  const senses: GenSense[] = w.packs.flatMap((p) => p.senses);
  const exercises = w.packs.flatMap((p) => p.exercises);
  const grammarTask = parseGrammarTask(id);
  if (grammarTask) {
    const owner = w.packs.find((p) => p.grammarRules?.some((r) => r.id === grammarTask.ruleId));
    if (!owner) return `grammar rule ${grammarTask.ruleId} is not in any shown pack`;
    const country = (ROUTE as readonly string[]).find((c) => loadedPacks()[c as CountryId]?.grammarRules?.some((r) => r.id === grammarTask.ruleId));
    if (country && !w.open.includes(country as CountryId)) return `grammar rule ${grammarTask.ruleId} belongs to ${country}, which is not open`;
    const before =
      grammarTask.kind === "check" ? seen : familiesSeenBefore(await loadGrammarDays(L.store), planId, grammarTask.ruleId);
    const items = grammarExercisesForTask(id, owner.grammarExercises ?? [], before);
    if (items.length === 0) return `grammar task ${id} has no exercises`;
    return null;
  }
  const game = parseGameTask(id);
  if (game) {
    const lookup = contentSenses();
    const rules = w.packs.flatMap((p) => p.grammarRules ?? []);
    const missing = game.senseIds.filter((s) => (ruleTokenSense(s, rules) ?? lookup(s)) === undefined);
    if (missing.length > 0) return `game names unknown senses ${missing.join(",")}`;
    return null;
  }
  const spelling = parseSpellingTask(id);
  const focus = parseFocusTask(id);
  const named = spelling?.senseIds ?? focus?.senseIds ?? (/^(learn|check|recall):(.+)$/.exec(id)?.[2] ? [/^(learn|check|recall):(.+)$/.exec(id)![2]!] : null);
  if (!named) return `unknown task id ${id}`;
  const absent = named.filter((s) => !senseExists(w, s));
  if (absent.length > 0) return `names senses missing from the packs: ${absent.join(",")}`;
  if (id.startsWith("check:")) {
    const items = exercisesForTask(id, exercises, seen, senses);
    if (items.length === 0) return "check has no unseen exercise";
    return null;
  }
  const items = exercisesForTask(id, exercises, seen, senses);
  if (items.length === 0 && !focus) return "no exercise can be built";
  for (const it of items) {
    const bad = it.exercise.senseIds.filter((s) => !s.startsWith("rule:") && !senseExists(w, s));
    if (bad.length > 0) return `exercise ${it.exercise.id} names missing senses ${bad.join(",")}`;
  }
  return null;
}

// ---- practice set (SetPlay in Play.tsx) --------------------------------------------

type SetSession = {
  planId: string;
  day: string;
  questions: PlannedPracticeQuestion[];
  today: GenSense[];
  studied: GenSense[];
  answers: PracticeAnswer[];
  ordinals: Map<string, number>;
  open: Set<string>;
};

function buildResult(s: SetSession, continueAfterSetEnd: boolean): PracticeSetResult {
  return buildPracticeSet({
    questions: s.questions,
    currentHistory: s.answers,
    meaningCandidates: { today: s.today, studied: s.studied },
    continueAfterSetEnd,
  });
}

async function finishCompleted(L: Learner, seq: number, s: SetSession, result: PracticeSetResult): Promise<void> {
  const finished = new Set([...result.done, ...result.dropped]);
  let any = false;
  for (const taskId of completedPracticeTaskIds(s.open, s.questions, finished)) {
    await finishTask(L.store, s.planId, taskId);
    s.open.delete(taskId);
    any = true;
  }
  if (any) await checkGate(L, seq);
}

/** The effect of SetPlay: rebuild the session from the store; null when nothing is playable. */
async function loadSet(L: Learner, w: Wiring, seq: number): Promise<{ session: SetSession; result: PracticeSetResult } | "missing" | null> {
  const store = L.store;
  const { pack, fallbackPacks } = w;
  const day = localDay(await store.serverNow());
  const plan = await store.getCurrentPlan();
  if (!plan) return null;
  const [events, seen, attempts, now] = await Promise.all([
    store.listEvidenceEvents(),
    store.listSeenFamilies(),
    store.listPlanAttempts(plan.id),
    store.serverNow(),
  ]);
  const planned = plan.tasks.filter((x) => isSetTask(x.taskId)).sort((a, b) => a.position - b.position);
  if (planned.length === 0) return null;
  const packs = [pack, ...fallbackPacks];
  const merged = { ...pack, senses: packs.flatMap((p) => p.senses) };
  const shownBy = (taskId: string): string[] => packs.flatMap((p) => sensesShownBy(taskId, p.exercises, merged.senses));
  // A same-day recall is not asked straight after a task that just showed its word.
  const tasks: typeof planned = [];
  const queue = [...planned];
  while (queue.length > 0) {
    const last = tasks[tasks.length - 1];
    const shown = last ? shownBy(last.taskId) : [];
    const at = queue.findIndex((x) => !(x.taskId.startsWith("recall:") && shown.includes(x.taskId.slice(7))));
    tasks.push(queue.splice(at === -1 ? 0 : at, 1)[0]!);
  }
  const focusOf = planned.some((x) => x.taskId.startsWith("focus:"))
    ? await currentFocusStatuses(store, contentItemKinds())
    : undefined;
  const taskItems: { taskId: string; items: ReturnType<typeof exercisesForTask> }[] = [];
  const open = new Set<string>();
  const finishNow: string[] = [];
  for (const task of tasks) {
    const prefix = `${plan.id}:${task.taskId}|`;
    const own = attempts.filter((a) => a.taskSlotId.startsWith(prefix));
    if (task.status === "pending") open.add(task.taskId);
    if (task.status === "done" && own.length === 0) continue;
    if (task.taskId.startsWith("check:")) {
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
      taskItems.push({ taskId: task.taskId, items });
      break;
    }
  }
  const questions = plannedPracticeQuestions(taskItems);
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
      exerciseKind: resumedItemKind(a.itemId, kinds),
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
  const session: SetSession = { planId: plan.id, day, questions, today, studied, answers, ordinals, open };
  if (questions.length === 0 && answers.length === 0 && open.size > 0) return "missing";
  const result = buildResult(session, true);
  await finishCompleted(L, seq, session, result);
  return { session, result };
}

/** Answer one set question as `onResult` does. */
async function answerSetQuestion(L: Learner, seq: number, s: SetSession, q: PracticeQuestion): Promise<void> {
  const planned = q.source === "planned" || q.source === "replacement";
  const slotTask = planned ? `${s.planId}:${q.taskId}` : `${s.planId}:set`;
  const itemSlot = q.source === "planned" ? undefined : `${q.source}:${q.exercise.id}`;
  const slot = `${slotTask}|${itemSlot ?? q.exercise.id}`;
  const ordinal = q.source === "planned" ? 1 : (s.ordinals.get(slot) ?? 0) + 1;
  const a = answerFor(L, q.exercise);
  const aided = a.aided || q.aided;
  recordShown(s.planId, exerciseTexts(q.exercise));
  const { outcome } = await recordAnswer(L.store, {
    taskId: slotTask,
    itemSlot,
    attemptOrdinal: ordinal,
    exercise: q.exercise,
    phase: q.phase,
    response: a.response,
    confidence: a.confidence,
    aided,
    operationId: crypto.randomUUID(),
  });
  s.ordinals.set(slot, ordinal);
  s.answers.push({
    taskId: planned ? q.taskId : undefined,
    itemId: q.exercise.id,
    senseIds: q.exercise.senseIds,
    exerciseKind: q.exercise.kind,
    evidenceType: q.exercise.evidenceType,
    phase: q.phase,
    outcome,
    confidence: a.confidence,
    aided,
    source: q.source,
  });
  pause(L);
  await finishCompleted(L, seq, s, buildResult(s, false));
}

/** Play the practice sets of the day until no set task is left (Today -> "set" -> ended -> Today). */
async function playSets(L: Learner, seq: number, country: CountryId): Promise<number> {
  let answered = 0;
  for (let round = 0; round < 80; round++) {
    const w = await wire(L.store);
    const loaded = await loadSet(L, w, seq);
    if (loaded === null) return answered;
    if (loaded === "missing") {
      const plan = await L.store.getCurrentPlan();
      const open = (plan?.tasks ?? []).filter((x) => isSetTask(x.taskId) && x.status === "pending").map((x) => x.taskId);
      record(L, "plan-content", seq, country, open.join(" "), "the practice set has no playable question for these open tasks");
      for (const id of open) await finishTask(L.store, plan!.id, id);
      return answered;
    }
    const { session } = loaded;
    if (session.open.size === 0) return answered;
    let result = loaded.result;
    let here = 0;
    while (result.status === "question" && result.nextQuestion) {
      await answerSetQuestion(L, seq, session, result.nextQuestion);
      here++;
      result = buildResult(session, false);
    }
    answered += here;
    // The "ended" view: the set just played.
    if (here > 0) {
      const total = ((session.answers.length - 1) % PRACTICE_SET_SIZE) + 1;
      const inSet = session.answers.slice(session.answers.length - total);
      L.sets.push({ seq, total, ids: inSet.map((a) => a.itemId) });
      if (total !== PRACTICE_SET_SIZE) {
        record(
          L,
          "practice-set",
          seq,
          country,
          `set (${result.status})`,
          `a practice set ended with ${total} questions, expected ${PRACTICE_SET_SIZE}; open tasks: ${[...session.open].join(" ")}`,
        );
      }
      const repeated = inSet.map((a) => a.itemId).filter((id, i, all) => all.indexOf(id) !== i);
      if (repeated.length > 0) {
        record(L, "practice-set", seq, country, "set", `the same exercise was asked twice in one set: ${[...new Set(repeated)].join(", ")}`);
      }
    }
    if (here === 0 && session.open.size > 0) {
      record(L, "practice-set", seq, country, [...session.open].join(" "), `the set offers no question (${result.status}) but tasks are still open`);
      const plan = await L.store.getCurrentPlan();
      for (const id of session.open) await finishTask(L.store, plan!.id, id);
      return answered;
    }
    if (session.open.size === 0) return answered;
  }
  record(L, "practice-set", seq, country, "set", "the sets did not finish in 80 rounds");
  return answered;
}

// ---- games and grammar (TaskPlay in Play.tsx) --------------------------------------

async function playGame(L: Learner, w: Wiring, seq: number, plan: StoredPlan, taskId: string, country: CountryId): Promise<number> {
  const day = localDay(await L.store.serverNow());
  const lookup = contentSenses();
  const game = parseGameTask(taskId);
  if (!game) return 0;
  const rules = w.packs.flatMap((p) => p.grammarRules ?? []);
  const senses = game.senseIds.map((id) => ruleTokenSense(id, rules) ?? lookup(id));
  if (senses.some((x) => x === undefined)) {
    record(L, "plan-content", seq, country, taskId, "a game names a sense that does not exist");
    await finishTask(L.store, plan.id, taskId);
    return 0;
  }
  const seed = attemptSeed(`${plan.id}:${taskId}`, taskId, 1, day);
  let items = gameItemsForTask(taskId, senses as ClozeSense[], seed);
  if (items.length === 0) {
    record(L, "plan-content", seq, country, taskId, "the game has no items");
    await finishTask(L.store, plan.id, taskId);
    return 0;
  }
  const attempts = await L.store.listPlanAttempts(plan.id);
  const done = new Set(attempts.filter((a) => a.taskSlotId.startsWith(`${plan.id}:${taskId}|`)).map((a) => a.itemId));
  items = items.filter((it) => !done.has(it.id));
  for (const item of items) {
    if (item.mechanic === "order") recordShown(plan.id, [item.answer.join(" ")]);
    await recordGameAnswer(L.store, {
      taskId: `${plan.id}:${taskId}`,
      attemptOrdinal: 1,
      item,
      result: gameResultFor(L, item),
      operationId: crypto.randomUUID(),
    });
    pause(L, 4000);
  }
  await finishTask(L.store, plan.id, taskId);
  await checkGate(L, seq);
  return items.length;
}

async function playGrammar(L: Learner, w: Wiring, seq: number, plan: StoredPlan, taskId: string, country: CountryId): Promise<number> {
  const g = parseGrammarTask(taskId);
  if (!g) return 0;
  const owner = w.packs.find((p) => p.grammarRules?.some((r) => r.id === g.ruleId));
  if (!owner) {
    record(L, "grammar-check", seq, country, taskId, `rule ${g.ruleId} is not in a shown pack`);
    await finishTask(L.store, plan.id, taskId);
    return 0;
  }
  const seen = await L.store.listSeenFamilies();
  const exercises = owner.grammarExercises ?? [];
  const all =
    g.kind === "check"
      ? grammarExercisesForTask(taskId, exercises, seen)
      : grammarExercisesForTask(taskId, exercises, familiesSeenBefore(await loadGrammarDays(L.store), plan.id, g.ruleId));
  if (all.length === 0) {
    record(L, "plan-content", seq, country, taskId, "the grammar task has no exercises");
    await finishTask(L.store, plan.id, taskId);
    return 0;
  }
  for (const it of all) {
    const a = answerFor(L, it.exercise);
    recordShown(plan.id, exerciseTexts(it.exercise));
    await recordAnswer(L.store, {
      taskId: `${plan.id}:${taskId}`,
      attemptOrdinal: 1,
      exercise: it.exercise,
      phase: it.phase,
      response: a.response,
      confidence: a.confidence,
      aided: a.aided,
      operationId: crypto.randomUUID(),
    });
    pause(L);
  }
  await finishTask(L.store, plan.id, taskId);
  await checkGate(L, seq);
  return all.length;
}

// ---- day assessment (DayAssessment.tsx) --------------------------------------------

async function playAssessment(L: Learner, w: Wiring, seq: number, plan: StoredPlan, country: CountryId): Promise<number> {
  const attempts = await L.store.listPlanAttempts(plan.id);
  const seen = await L.store.listSeenFamilies();
  const allExercises = w.packs.flatMap((p) => p.exercises);
  const byId = new Map(allExercises.map((e) => [e.id, e]));
  const own = attempts.filter((a) => !a.taskSlotId.startsWith(`${plan.id}:${ASSESSMENT_TASK_ID}|`));
  const shown = [
    ...listShown(plan.id),
    ...own.flatMap((a) => {
      const ex = byId.get(a.itemId);
      return ex ? exerciseTexts(ex) : [];
    }),
  ];
  const senses = w.packs.flatMap((p) => p.senses);
  const items = buildDayAssessment({
    planId: plan.id,
    taskIds: [...plan.tasks].sort((a, b) => a.position - b.position).map((x) => x.taskId),
    senses: senses.filter((x, i) => senses.findIndex((y) => y.id === x.id) === i),
    exercises: allExercises,
    seen,
    shown,
    shownItemIds: own.map((a) => a.itemId),
  });
  if (items.length > ASSESSMENT_CAP) {
    record(L, "assessment", seq, country, ASSESSMENT_TASK_ID, `the assessment has ${items.length} items, the cap is ${ASSESSMENT_CAP}`);
  }
  for (const ex of items) {
    const a = answerFor(L, ex);
    await recordAnswer(L.store, {
      taskId: `${plan.id}:${ASSESSMENT_TASK_ID}`,
      attemptOrdinal: 1,
      exercise: ex,
      phase: "practice",
      response: a.response,
      confidence: a.confidence,
      aided: a.aided,
      operationId: crypto.randomUUID(),
    });
    pause(L);
  }
  await finishTask(L.store, plan.id, ASSESSMENT_TASK_ID);
  await L.store.markDayAssessed(plan.id);
  return items.length;
}

// ---- one learning day --------------------------------------------------------------

/** Today's rows: set tasks are one row at the first set task (see `collapseSets` in Today.tsx). */
function nextRow(plan: StoredPlan): { kind: "set" } | { kind: "task"; task: StoredTask } | null {
  const raw = [...plan.tasks].sort((a, b) => a.position - b.position);
  const firstSet = raw.find((x) => isSetTask(x.taskId));
  const setPending = raw.some((x) => isSetTask(x.taskId) && x.status !== "done");
  for (const x of raw) {
    if (isSetTask(x.taskId)) {
      if (x === firstSet && setPending) return { kind: "set" };
      continue;
    }
    if (x.status === "pending") return { kind: "task", task: x };
  }
  return null;
}

async function spellingInvariant(L: Learner, seq: number, country: CountryId): Promise<void> {
  const lemmas = contentLemmas();
  const statuses = await loadSpellingAnalysis(L.store, (id) => lemmas(id) ?? null);
  for (const s of statuses) {
    const episode = L.supported.get(s.category);
    if (s.status === "supported") {
      // An episode starts when a pattern becomes supported (again) and ends when it is not.
      if (!episode) L.supported.set(s.category, { at: seq, checked: false });
    } else if (s.status !== "practising") {
      L.supported.delete(s.category);
    }
    const open = L.supported.get(s.category);
    if (!open || open.checked || seq < open.at + 3) continue;
    open.checked = true;
    // Still supported three learning days on: a practice must have been planned meanwhile.
    if (s.status !== "supported") continue;
    const planned = [...L.plansBySeq].some(
      ([q, ids]) => q > open.at && q <= open.at + 3 && ids.some((id) => id.startsWith(`spell:${s.category}:`)),
    );
    if (!planned) {
      const spelled = [...L.plansBySeq]
        .filter(([q]) => q > open.at && q <= open.at + 3)
        .map(([q, ids]) => `${q}:${ids.filter((id) => /^(spell|transfer):/.test(id)).join("|") || "-"}`);
      record(
        L,
        "spelling-practice",
        open.at,
        country,
        `spell:${s.category}`,
        `pattern ${s.category} became supported but no practice was planned on days ${open.at + 1}-${open.at + 3} (practised on day ${s.practiceSeq ?? "never"}; spelling tasks planned: ${spelled.join(" ")})`,
      );
    }
  }
}

/** Run one full learning day: plan, every task in order, assessment. Does not move the clock. */
export async function runLearningDay(L: Learner): Promise<DayLog> {
  const started = Date.now();
  const w0 = await wire(L.store);
  const country = w0.current;
  const planBefore = await L.store.getCurrentPlan();
  const plan = await planCurrent(
    L.store,
    w0.senseIds,
    w0.playable,
    contentShows(),
    contentLemmas(),
    contentSenses(),
    contentItemKinds(),
    w0.grammar,
  );
  const seq = plan.seq;
  if (planBefore && plan.id === planBefore.id) record(L, "plan-content", seq, country, "plan", "the learner opened the same learning day twice");
  L.daysIn[country] += 1;
  L.firstSeq[country] ??= seq;
  L.forcedSpelling.remainingToday = seq >= 2 && seq <= 4 ? 3 : 0;
  const taskIds = plan.tasks.sort((a, b) => a.position - b.position).map((x) => x.taskId);
  L.plansBySeq.set(seq, taskIds);

  // Invariants on the plan.
  if (plan.tasks.length === 0) record(L, "plan-content", seq, country, "plan", "the plan has no task");
  const seenAtPlan = await L.store.listSeenFamilies();
  for (const task of plan.tasks) {
    const problem = await taskProblem(L, w0, task, plan.id, seenAtPlan);
    if (problem) record(L, parseGrammarTask(task.taskId) ? "grammar-check" : "plan-content", seq, country, task.taskId, problem);
    if (parseGrammarTask(task.taskId)?.kind === "lesson") {
      const rule = parseGrammarTask(task.taskId)!.ruleId;
      if (loadedPacks()[country]?.grammarRules?.some((r) => r.id === rule)) L.glessonSeen[country] = true;
    }
  }
  if (needsAssessment(taskIds) && !plan.tasks.some((x) => x.kind === "day_assessment")) {
    record(L, "assessment", seq, country, ASSESSMENT_TASK_ID, "the plan has study tasks but no day assessment");
  }
  if (L.justOpened === country) {
    const names = new Set(w0.pack.senses.filter((s) => loadedPacks()[country]?.senses.some((x) => x.id === s.id)).map((s) => s.id));
    const carries = taskIds.some((id) => [...names].some((n) => id.endsWith(`:${n}`) || id.includes(`+${n}`) || id.includes(`:${n}+`)));
    if (!carries) record(L, "route", seq, country, "plan", `the first day of ${country} has no task with its senses`);
    L.justOpened = null;
  }

  let answers = 0;
  for (let guard = 0; guard < 300; guard++) {
    const current = (await L.store.getCurrentPlan()) as StoredPlan;
    const row = nextRow(current);
    if (!row) break;
    const w = await wire(L.store);
    if (row.kind === "set") {
      const before = answers;
      answers += await playSets(L, seq, country);
      if (answers === before) {
        const still = (await L.store.getCurrentPlan())!.tasks.some((x) => isSetTask(x.taskId) && x.status === "pending");
        if (still) {
          record(L, "plan-content", seq, country, "set", "the set made no progress");
          for (const x of current.tasks.filter((t) => isSetTask(t.taskId) && t.status === "pending")) await finishTask(L.store, current.id, x.taskId);
        }
      }
    } else if (row.task.kind === "day_assessment") {
      break;
    } else if (parseGameTask(row.task.taskId)) {
      answers += await playGame(L, w, seq, current, row.task.taskId, country);
    } else if (parseGrammarTask(row.task.taskId)) {
      answers += await playGrammar(L, w, seq, current, row.task.taskId, country);
    } else {
      record(L, "plan-content", seq, country, row.task.taskId, "no screen plays this task");
      await finishTask(L.store, current.id, row.task.taskId);
    }
    pause(L, 10_000);
  }

  // The assessment opens once every study task is done.
  const after = (await L.store.getCurrentPlan()) as StoredPlan;
  const assessTask = after.tasks.find((x) => x.kind === "day_assessment");
  const studyOpen = after.tasks.filter((x) => x.kind !== "day_assessment" && x.status === "pending");
  if (studyOpen.length > 0) record(L, "plan-content", seq, country, studyOpen.map((x) => x.taskId).join(" "), "study tasks are still pending at the end of the day");
  if (assessTask) {
    const w = await wire(L.store);
    answers += await playAssessment(L, w, seq, after, country);
  } else if (after.tasks.length > 0 && after.assessedAt === null) {
    // Today.tsx: a finished day with no study work counts as assessed.
    await L.store.markDayAssessed(after.id);
  }
  const done = (await L.store.getCurrentPlan()) as StoredPlan;
  if (done.assessedAt === null && done.tasks.length > 0) record(L, "assessment", seq, country, "day", "the day did not finish");

  await checkGate(L, seq);
  await spellingInvariant(L, seq, country);
  if (L.daysIn[country] === 3 && (loadedPacks()[country]?.grammarRules?.length ?? 0) > 0 && !L.glessonSeen[country]) {
    record(L, "grammar-lesson", seq, country, "glesson:*", `no grammar lesson for a new rule in the first 3 learning days of ${country}`);
  }
  const log: DayLog = {
    seq,
    country,
    localDay: plan.localDay,
    taskIds,
    answers,
    ms: Date.now() - started,
  };
  L.log.push(log);
  if (process.env.JOURNEY_LOG) {
    const open = L.violations.length;
    process.stderr.write(`day ${seq} ${country} ${plan.localDay} tasks=${taskIds.length} answers=${answers} ${log.ms}ms violations=${open}\n`);
  }
  return log;
}

/** Move the clock to the next study day: at least 24 hours after the last answer, mornings. */
export function nextStudyDay(L: Learner): void {
  const now = L.clock.now();
  const after = new Date(now.getTime() + 24 * HOUR + 60_000);
  const day = localDay(after);
  // Study at about 08:00 Asia/Jerusalem; never later than 20:00 (then the next morning).
  const morning = new Date(`${day}T06:00:00Z`);
  const evening = new Date(`${day}T18:00:00Z`);
  if (after.getTime() <= morning.getTime()) L.clock.set(morning);
  else if (after.getTime() >= evening.getTime()) L.clock.set(new Date(morning.getTime() + 24 * HOUR));
  else L.clock.set(after);
}

// ---- the whole route ---------------------------------------------------------------

export const JOURNEY_START = new Date("2026-12-24T06:00:00Z");

export async function createLearner(options: { seed?: number; start?: Date } = {}): Promise<Learner> {
  const clock = createClock(options.start ?? JOURNEY_START);
  const store = createMemoryStore({ now: () => clock.now() });
  const L: Learner = {
    store,
    clock,
    rng: seededRandom(options.seed ?? 20),
    log: [],
    violations: [],
    daysIn: { switzerland: 0, england: 0, italy: 0, japan: 0 },
    transitions: [],
    justOpened: null,
    firstSeq: {},
    glessonSeen: {},
    supported: new Map(),
    plansBySeq: new Map(),
    sets: [],
    forcedSpelling: { remainingToday: 0 },
  };
  await setup(L);
  await placement(L);
  nextStudyDay(L);
  return L;
}

export async function currentCountry(L: Learner): Promise<CountryId> {
  return (await wire(L.store)).current;
}

function correctResponse(exercise: Exercise): Response {
  if (exercise.kind === "choice") return { kind: "choice", index: exercise.correctIndex };
  if (exercise.kind === "match") {
    return { kind: "match", pairs: Object.fromEntries(exercise.pairs.map((pair) => [pair.english, pair.senseId])) };
  }
  return { kind: "typed", text: exercise.acceptedAnswers[0] ?? "" };
}

function incorrectResponse(exercise: Exercise): Response {
  if (exercise.kind === "choice") {
    return { kind: "choice", index: exercise.options.findIndex((_, index) => index !== exercise.correctIndex) };
  }
  if (exercise.kind === "match") return { kind: "match", pairs: {} };
  return { kind: "typed", text: "__journey_incorrect__" };
}

async function gateEvidence(
  L: Learner,
  country: CountryId,
  senseId: string,
  exercise: Exercise,
  phase: "initial" | "delayed",
  step: string,
  correct: boolean,
): Promise<void> {
  const targeted = { ...exercise, senseIds: [senseId] };
  await recordAnswer(L.store, {
    taskId: "journeyGate",
    itemSlot: `${country}:${senseId}:${step}`,
    attemptOrdinal: 1,
    exercise: targeted,
    phase,
    response: correct ? correctResponse(targeted) : incorrectResponse(targeted),
    confidence: "knew",
    aided: false,
    operationId: crypto.randomUUID(),
  });
}

/**
 * Position a sampled journey at the next country without replaying every allocation day.
 * Evidence still goes through the real answer recorder and mastery evaluator, uses independent
 * families, observes the 24/72-hour waits, and unlocks only through checkGate.
 */
export async function passCurrentCountryForSample(L: Learner): Promise<void> {
  const country = await currentCountry(L);
  const pack = loadedPacks()[country];
  if (!pack) throw new Error(`no loaded pack for ${country}`);
  const transitionCount = L.transitions.length;

  await checkGate(L, L.log.at(-1)?.seq ?? 0);
  if (L.transitions.length !== transitionCount) {
    throw new Error(`${country} unexpectedly passed its gate before sampled gate evidence`);
  }

  const selected = pack.senses.map((sense) => {
    const exercises = pack.exercises.filter((exercise) => exercise.senseIds.includes(sense.id));
    const recall = exercises.find((exercise) => exercise.evidenceType === "recall");
    const comprehension = exercises.find(
      (exercise) => exercise.evidenceType === "comprehension" && exercise.familyId !== recall?.familyId,
    );
    const delayed = exercises.find(
      (exercise) => exercise.familyId !== recall?.familyId && exercise.familyId !== comprehension?.familyId,
    );
    const verified = exercises.find(
      (exercise) =>
        exercise.familyId !== recall?.familyId &&
        exercise.familyId !== comprehension?.familyId &&
        exercise.familyId !== delayed?.familyId,
    ) ?? genCheck(sense, 1, exercises);
    if (!recall || !comprehension || !delayed) {
      throw new Error(`${country}:${sense.id} does not have three independent evidence families`);
    }
    return { senseId: sense.id, recall, comprehension, delayed, verified };
  });

  for (const item of selected) {
    await gateEvidence(L, country, item.senseId, item.recall, "initial", "reset", false);
  }
  // Stable ordering matters when evidence ids are random: the fresh cycle starts later.
  L.clock.tick(1000);
  for (const item of selected) {
    await gateEvidence(L, country, item.senseId, item.recall, "initial", "recall", true);
    await gateEvidence(L, country, item.senseId, item.comprehension, "initial", "comprehension", true);
  }
  L.clock.tick(24 * HOUR + 60_000);
  for (const item of selected) {
    await gateEvidence(L, country, item.senseId, item.delayed, "delayed", "delayed-24h", true);
  }
  L.clock.tick(72 * HOUR + 60_000);
  for (const item of selected) {
    await gateEvidence(L, country, item.senseId, item.verified, "delayed", "delayed-72h", true);
  }

  await checkGate(L, L.log.at(-1)?.seq ?? 0);
  if (L.transitions.length !== transitionCount + 1 || L.transitions.at(-1)?.from !== country) {
    const events = await L.store.listEvidenceEvents();
    const now = await L.store.serverNow();
    const missing = pack.senses
      .map((sense) => ({ sense: sense.id, result: evaluateSense(events.filter((event) => event.senseId === sense.id), now) }))
      .filter(({ result }) => !result.everVerifiedValid)
      .map(({ sense, result }) => `${sense}:${result.state}`);
    throw new Error(`${country} did not pass through the real gate after valid sampled evidence; missing ${missing.join(", ")}`);
  }
}

/**
 * A learner at the first learning day of a country (the plan is not made yet; the clock is on
 * that morning), reached by running the scripted learner through every earlier country.
 */
export async function startOfCountry(
  countryId: CountryId,
  options: { seed?: number; start?: Date; maxDays?: number } = {},
): Promise<{ store: MemoryStore; clock: Clock; learner: Learner }> {
  const L = await createLearner(options);
  const limit = options.maxDays ?? 600;
  for (let i = 0; i < limit && (await currentCountry(L)) !== countryId; i++) {
    await runLearningDay(L);
    nextStudyDay(L);
  }
  if ((await currentCountry(L)) !== countryId) throw new Error(`${countryId} was not reached in ${limit} learning days`);
  return { store: L.store, clock: L.clock, learner: L };
}

export type JourneyReport = {
  learner: Learner;
  /** Learning days run in each country and the wall-clock time they took. */
  perCountry: Record<CountryId, { days: number; ms: number }>;
  totalMs: number;
};

/** Run representative real days and real gates without replaying every allocation day. */
export async function runSampledJourney(options: { seed?: number; start?: Date } = {}): Promise<JourneyReport> {
  const started = Date.now();
  const L = await createLearner(options);
  for (const country of ROUTE) {
    const days = country === "switzerland" ? 7 : 3;
    for (let day = 0; day < days; day++) {
      await runLearningDay(L);
      nextStudyDay(L);
    }
    if (country !== "japan") await passCurrentCountryForSample(L);
  }
  const perCountry = Object.fromEntries(
    ROUTE.map((country) => [
      country,
      {
        days: L.daysIn[country],
        ms: L.log.filter((day) => day.country === country).reduce((sum, day) => sum + day.ms, 0),
      },
    ]),
  ) as JourneyReport["perCountry"];
  return { learner: L, perCountry, totalMs: Date.now() - started };
}

/** Run the route to Japan and `japanDays` full learning days there. */
export async function runJourney(options: { seed?: number; start?: Date; japanDays?: number; maxDays?: number } = {}): Promise<JourneyReport> {
  const started = Date.now();
  const L = await createLearner(options);
  const japanDays = options.japanDays ?? 3;
  const limit = options.maxDays ?? 600;
  for (let i = 0; i < limit; i++) {
    await runLearningDay(L);
    if (L.daysIn.japan >= japanDays) break;
    nextStudyDay(L);
  }
  if (L.daysIn.japan < japanDays) {
    record(L, "reach-japan", L.log.length, await currentCountry(L), "route", `Japan was not reached with ${japanDays} days in ${limit} learning days`);
  }
  const perCountry = Object.fromEntries(
    ROUTE.map((c) => [c, { days: L.daysIn[c], ms: L.log.filter((d) => d.country === c).reduce((sum, d) => sum + d.ms, 0) }]),
  ) as JourneyReport["perCountry"];
  return { learner: L, perCountry, totalMs: Date.now() - started };
}

