import type { Exercise } from "../content/exercise";
import type { AttemptOutcome, Confidence } from "../core/fsrs";
import { genGlossChoice, genMeaningHelper, genRewrite, type GenSense } from "./generatedItems";

export const PRACTICE_SET_SIZE = 10;

export type PracticePhase = "initial" | "delayed" | "practice";
export type PracticeSource = "planned" | "helper" | "rewrite" | "filler" | "replacement";

export type PlannedPracticeQuestion = {
  taskId: string;
  /** Every plan task satisfied by this question; shared exercises have several owners. */
  taskIds?: string[];
  exercise: Exercise;
  phase: PracticePhase;
};

type TaskQuestionItems = {
  taskId: string;
  items: { exercise: Exercise; phase: PracticePhase }[];
};

/**
 * Build one plan's question list. An exercise shared by several tasks is listed once,
 * in plan order, while retaining every task that the answer completes.
 */
export function plannedPracticeQuestions(tasks: TaskQuestionItems[]): PlannedPracticeQuestion[] {
  const questions: PlannedPracticeQuestion[] = [];
  const byExerciseId = new Map<string, PlannedPracticeQuestion>();
  for (const task of tasks) {
    for (const item of task.items) {
      const shared = byExerciseId.get(item.exercise.id);
      if (shared) {
        const owners = shared.taskIds ?? [shared.taskId];
        if (!owners.includes(task.taskId)) shared.taskIds = [...owners, task.taskId];
        continue;
      }
      const question = { taskId: task.taskId, taskIds: [task.taskId], ...item };
      questions.push(question);
      byExerciseId.set(item.exercise.id, question);
    }
  }
  return questions;
}

/** Tasks whose (possibly shared) questions have all been answered or dropped. */
export function completedPracticeTaskIds(
  openTaskIds: Iterable<string>,
  questions: PlannedPracticeQuestion[],
  finished: ReadonlySet<PlannedPracticeQuestion>,
): string[] {
  return [...openTaskIds].filter((taskId) => {
    const own = questions.filter((q) => (q.taskIds ?? [q.taskId]).includes(taskId));
    return own.length > 0 && own.every((q) => finished.has(q));
  });
}

/** One answered set question, in canonical answer order. */
export type PracticeAnswer = {
  taskId?: string;
  itemId: string;
  senseIds: string[];
  exerciseKind: Exercise["kind"];
  evidenceType?: Exercise["evidenceType"];
  phase: PracticePhase;
  outcome: AttemptOutcome;
  confidence: Confidence | null;
  aided: boolean;
  source: PracticeSource;
};

export type MeaningCandidates = GenSense[] | { today: GenSense[]; studied: GenSense[] };

export type PracticeSetInput = {
  questions: PlannedPracticeQuestion[];
  currentHistory: PracticeAnswer[];
  previousHistory?: PracticeAnswer[];
  meaningCandidates: MeaningCandidates;
  /** Set by the caller after the learner explicitly continues from a set-end screen. */
  continueAfterSetEnd?: boolean;
};

export type WordWritingState = {
  wrongInRow: number;
  correctInRow: number;
  writingComplete: boolean;
  helper: "none" | "due" | "gap" | "rewrite";
  remainingGap: number;
};

export type PracticeQuestion = PlannedPracticeQuestion & { source: PracticeSource; aided: boolean };

export type PracticeSetResult = {
  setNumber: number;
  positionNumber: number;
  position: string;
  status: "question" | "set_end" | "plan_end";
  nextQuestion: PracticeQuestion | null;
  done: PlannedPracticeQuestion[];
  dropped: PlannedPracticeQuestion[];
  writingState: Record<string, WordWritingState>;
};

type Cycle = { senseId: string; step: "helper" | "gap" | "rewrite"; gap: number; order: number };
type MutableWord = { wrong: number; streak: number; complete: boolean };

function splitCandidates(candidates: MeaningCandidates): { today: GenSense[]; studied: GenSense[] } {
  return Array.isArray(candidates) ? { today: candidates, studied: [] } : candidates;
}

function isWriting(answer: PracticeAnswer): boolean {
  return answer.exerciseKind === "typed" && answer.evidenceType !== "comprehension";
}

function isLearnPractice(answer: PracticeAnswer): boolean {
  return answer.phase === "practice" && answer.taskId?.startsWith("learn:") === true;
}

function isDecided(answer: PracticeAnswer): answer is PracticeAnswer & { outcome: "correct" | "incorrect" } {
  return answer.outcome === "correct" || answer.outcome === "incorrect";
}

/** Pure reconstruction of the next question and all DEC-37 writing state. */
export function buildPracticeSet(input: PracticeSetInput): PracticeSetResult {
  const previous = input.previousHistory ?? [];
  const words = new Map<string, MutableWord>();
  const cycles = new Map<string, Cycle>();
  let order = 0;

  const word = (id: string): MutableWord => {
    let state = words.get(id);
    if (!state) {
      state = { wrong: 0, streak: 0, complete: false };
      words.set(id, state);
    }
    return state;
  };

  const replay = (history: PracticeAnswer[], countStreak: boolean): void => {
    for (const answer of history) {
      // Every intervening question on another word advances every active helper gap.
      for (const cycle of cycles.values()) {
        if (cycle.step === "gap" && !answer.senseIds.includes(cycle.senseId)) {
          cycle.gap -= 1;
          if (cycle.gap === 0) cycle.step = "rewrite";
        }
      }

      if (answer.source === "helper") {
        for (const id of answer.senseIds) {
          const state = word(id);
          state.wrong = 0;
          cycles.set(id, { senseId: id, step: "gap", gap: 3, order: cycles.get(id)?.order ?? order++ });
        }
        continue;
      }
      if (answer.source === "rewrite") {
        for (const id of answer.senseIds) cycles.delete(id);
      }
      if (!isWriting(answer) || answer.aided || !isDecided(answer)) continue;

      for (const id of answer.senseIds) {
        const state = word(id);
        if (answer.outcome === "correct") state.wrong = 0;
        else {
          state.wrong += 1;
          if (state.wrong >= 2 && !cycles.has(id)) {
            cycles.set(id, { senseId: id, step: "helper", gap: 0, order: order++ });
          }
        }

        if (!countStreak || isLearnPractice(answer)) continue;
        if (answer.outcome === "correct") state.streak += 1;
        else state.streak = 0;
        if (state.streak >= 2) state.complete = true;
      }
    }
  };

  replay(previous, false);
  // A writing streak is per learning day, while wrong runs and helper cycles carry.
  for (const state of words.values()) {
    state.streak = 0;
    state.complete = false;
  }
  replay(input.currentHistory, true);

  const doneIndexes = new Set<number>();
  for (const answer of input.currentHistory) {
    if (answer.source !== "planned" && answer.source !== "replacement") continue;
    const exact = input.questions.findIndex(
      (q, index) => !doneIndexes.has(index) && q.exercise.id === answer.itemId &&
        (answer.taskId === undefined || q.taskId === answer.taskId),
    );
    if (exact >= 0) doneIndexes.add(exact);
  }

  const isDropped = (question: PlannedPracticeQuestion): boolean =>
    question.phase !== "delayed" && question.exercise.kind === "typed" &&
    question.exercise.senseIds.some((id) => word(id).complete);
  const droppedIndexes = new Set<number>();
  input.questions.forEach((question, index) => {
    if (!doneIndexes.has(index) && isDropped(question)) droppedIndexes.add(index);
  });

  const answeredInSet = input.currentHistory.length % PRACTICE_SET_SIZE;
  const stoppedAtSetEnd = input.currentHistory.length > 0 && answeredInSet === 0 && !input.continueAfterSetEnd;
  const setNumber = stoppedAtSetEnd
    ? input.currentHistory.length / PRACTICE_SET_SIZE
    : Math.floor(input.currentHistory.length / PRACTICE_SET_SIZE) + 1;
  const positionNumber = stoppedAtSetEnd ? PRACTICE_SET_SIZE : answeredInSet + 1;
  const base = {
    setNumber,
    positionNumber,
    position: `${positionNumber} of ${PRACTICE_SET_SIZE}`,
    done: [...doneIndexes].sort((a, b) => a - b).map((i) => input.questions[i]!),
    dropped: [...droppedIndexes].sort((a, b) => a - b).map((i) => input.questions[i]!),
  };

  const allSenseIds = new Set<string>();
  for (const question of input.questions) for (const id of question.exercise.senseIds) allSenseIds.add(id);
  for (const answer of [...previous, ...input.currentHistory]) for (const id of answer.senseIds) allSenseIds.add(id);
  for (const id of cycles.keys()) allSenseIds.add(id);
  const writingState = (): Record<string, WordWritingState> => Object.fromEntries(
    [...allSenseIds].map((id) => {
      const state = word(id);
      const cycle = cycles.get(id);
      return [id, {
        wrongInRow: state.wrong,
        correctInRow: state.streak,
        writingComplete: state.complete,
        helper: cycle?.step === "helper" ? "due" : (cycle?.step ?? "none"),
        remainingGap: cycle?.gap ?? 0,
      }];
    }),
  );

  if (stoppedAtSetEnd) {
    return { ...base, status: "set_end", nextQuestion: null, writingState: writingState() };
  }

  const candidates = splitCandidates(input.meaningCandidates);
  const senseById = new Map([...candidates.today, ...candidates.studied].map((sense) => [sense.id, sense]));
  const pending = [...cycles.values()]
    .filter((cycle) => !word(cycle.senseId).complete)
    .sort((a, b) => a.order - b.order);
  const due = pending.find((cycle) => cycle.step === "helper" || cycle.step === "rewrite");
  if (due) {
    const sense = senseById.get(due.senseId);
    if (sense) {
      const source = due.step === "helper" ? "helper" : "rewrite";
      const exercise = source === "helper"
        ? genMeaningHelper(sense, [...candidates.today, ...candidates.studied])
        : genRewrite(
            sense,
            input.questions
              .map((question) => question.exercise)
              .filter((exercise) => exercise.senseIds.includes(sense.id)),
          );
      return {
        ...base,
        status: "question",
        nextQuestion: {
          taskId: `${source}:${sense.id}`,
          exercise,
          phase: "practice",
          source,
          aided: source === "helper",
        },
        writingState: writingState(),
      };
    }
  }

  const blocked = new Set(pending.filter((cycle) => cycle.step === "gap").map((cycle) => cycle.senseId));
  const nextPlannedIndex = input.questions.findIndex((question, index) =>
    !doneIndexes.has(index) && !droppedIndexes.has(index) &&
    !question.exercise.senseIds.some((id) => blocked.has(id)),
  );
  if (nextPlannedIndex >= 0) {
    const question = input.questions[nextPlannedIndex]!;
    const replacesDroppedQuestion = [...droppedIndexes].some((index) => index < nextPlannedIndex);
    return {
      ...base,
      status: "question",
      nextQuestion: {
        ...question,
        source: replacesDroppedQuestion ? "replacement" : "planned",
        aided: false,
      },
      writingState: writingState(),
    };
  }

  // Fill only a set that has already started (or one carrying an unfinished helper
  // cycle). Finishing a full set must not create a brand-new filler-only set.
  if (answeredInSet === 0 && pending.length === 0) {
    return { ...base, status: "plan_end", nextQuestion: null, writingState: writingState() };
  }

  const fillerHistory = input.currentHistory.filter((answer) => answer.source === "filler");
  // A set avoids asking the same question twice: a word whose gloss question the set already
  // holds comes last, and only a pool with no other word repeats one.
  const inSet = new Set(input.currentHistory.slice(input.currentHistory.length - answeredInSet).map((a) => a.itemId));
  const eligibleTier = (list: GenSense[]): GenSense[] => list.filter(
    (sense) => !blocked.has(sense.id) && !word(sense.id).complete,
  );
  const notInSet = (list: GenSense[]): GenSense[] => list.filter((sense) => !inSet.has(`gen:gloss:${sense.id}`));
  const eligible = eligibleTier(candidates.today);
  const eligibleStudied = eligibleTier(candidates.studied);
  const pool = [
    notInSet(eligible),
    notInSet(eligibleStudied),
    eligible,
    eligibleStudied,
  ].find((tier) => tier.length > 0) ?? [];
  if (pool.length > 0) {
    const count = (id: string): number => fillerHistory.filter((answer) => answer.senseIds.includes(id)).length;
    const sense = pool.reduce((best, item) => count(item.id) < count(best.id) ? item : best);
    const exercise = genGlossChoice(sense, [...candidates.today, ...candidates.studied]);
    return {
      ...base,
      status: "question",
      nextQuestion: {
        taskId: `filler:${sense.id}`,
        exercise,
        phase: "practice",
        source: "filler",
        aided: false,
      },
      writingState: writingState(),
    };
  }

  const hasBlockedPlannedQuestion = input.questions.some(
    (_question, index) => !doneIndexes.has(index) && !droppedIndexes.has(index),
  );
  // No question on the helper's word may consume its three-question gap. End this
  // short set without declaring the plan complete; a later set/day can supply other words.
  if (hasBlockedPlannedQuestion || pending.length > 0) {
    return { ...base, status: "set_end", nextQuestion: null, writingState: writingState() };
  }

  return { ...base, status: "plan_end", nextQuestion: null, writingState: writingState() };
}
