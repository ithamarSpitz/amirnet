import type { Exercise, Response } from "../content/exercise";
import type { Confidence } from "../core/fsrs";
import { grade } from "../core/grading";
import type { LearningStore } from "../data/learningStore";
import { gradeGame, type GameItem, type GameResult } from "../games/gameItems";
import { isRuleUnit } from "./grammarTasks";
import { classifySpelling } from "./spelling";

export type AnswerInput = {
  taskId: string;
  attemptOrdinal: number;
  exercise: Exercise;
  phase: "initial" | "delayed" | "practice";
  response: Response;
  confidence: Confidence | null;
  aided: boolean;
  operationId: string;
  /** Replaces the item part of the slot (`<taskId>|<itemSlot>`); default is the exercise id. */
  itemSlot?: string;
};

const MAX_REMEMBERED = 500;

/**
 * Opportunities already allocated for an operation. Allocation is keyed by local day on
 * the store, so a retry after midnight must reuse the first opportunity instead of
 * allocating a new one (which the store would reject as an operation conflict).
 */
const allocated = new Map<string, { slot: string; ordinal: number; opportunityId: string }>();

function remember(operationId: string, slot: string, ordinal: number, opportunityId: string): void {
  allocated.delete(operationId);
  allocated.set(operationId, { slot, ordinal, opportunityId });
  if (allocated.size > MAX_REMEMBERED) {
    const oldest = allocated.keys().next().value;
    if (oldest !== undefined) allocated.delete(oldest);
  }
}

/**
 * Record one answered exercise. Resolves only after the store confirms the attempt;
 * a StoreError rejects unchanged, and retrying with the same operationId is safe.
 */
export async function recordAnswer(
  store: LearningStore,
  input: AnswerInput,
): Promise<{ outcome: "correct" | "incorrect"; submittedAt: Date }> {
  const { exercise } = input;
  const outcome = grade(exercise, input.response);
  const slot = `${input.taskId}|${input.itemSlot ?? exercise.id}`;
  const prior = allocated.get(input.operationId);
  let opportunityId: string;
  if (prior && prior.slot === slot && prior.ordinal === input.attemptOrdinal) {
    opportunityId = prior.opportunityId;
  } else {
    opportunityId = await store.allocateOpportunity({
      taskSlotId: slot,
      attemptOrdinal: input.attemptOrdinal,
      itemId: exercise.id,
      itemVersion: exercise.version,
      evidenceType: exercise.evidenceType,
      phase: input.phase,
      familyId: exercise.familyId,
      senseIds: exercise.senseIds,
    });
    remember(input.operationId, slot, input.attemptOrdinal, opportunityId);
  }
  const { submittedAt } = await store.submitAttempt({
    opportunityId,
    operationId: input.operationId,
    outcome,
    confidence: input.confidence,
    aided: input.aided,
  });
  // Spelling categories of a wrong typed recall answer (learning-day slots only). Never
  // awaited by the caller's result: a failure retries once and is then dropped silently.
  if (
    outcome === "incorrect" &&
    exercise.kind === "typed" &&
    exercise.evidenceType === "recall" &&
    input.response.kind === "typed" &&
    // A grammar rule has no spelling profile: the server would store `rule:...` as the sense.
    !exercise.senseIds.some(isRuleUnit) &&
    isPlanSlot(input.taskId)
  ) {
    const d = classifySpelling(exercise.acceptedAnswers, input.response.text);
    if (d !== null && d.kind === "spelling") {
      void keepSpelling(store, opportunityId, d.categories, d.typo);
    }
  }
  return { outcome, submittedAt };
}

export type GameAnswerInput = {
  taskId: string;
  attemptOrdinal: number;
  item: GameItem;
  result: GameResult;
  operationId: string;
};

/**
 * Record the first check of a game as a practice attempt (comprehension, unaided, no
 * confidence). Same opportunity reuse and retry safety as recordAnswer; never classifies
 * spelling.
 */
export async function recordGameAnswer(
  store: LearningStore,
  input: GameAnswerInput,
): Promise<{ outcome: "correct" | "incorrect"; submittedAt: Date }> {
  const { item } = input;
  const outcome = gradeGame(item, input.result);
  const slot = `${input.taskId}|${item.id}`;
  const prior = allocated.get(input.operationId);
  let opportunityId: string;
  if (prior && prior.slot === slot && prior.ordinal === input.attemptOrdinal) {
    opportunityId = prior.opportunityId;
  } else {
    opportunityId = await store.allocateOpportunity({
      taskSlotId: slot,
      attemptOrdinal: input.attemptOrdinal,
      itemId: item.id,
      itemVersion: item.version,
      evidenceType: "comprehension",
      phase: "practice",
      familyId: item.familyId,
      senseIds: item.senseIds,
    });
    remember(input.operationId, slot, input.attemptOrdinal, opportunityId);
  }
  const { submittedAt } = await store.submitAttempt({
    opportunityId,
    operationId: input.operationId,
    outcome,
    confidence: null,
    aided: false,
  });
  return { outcome, submittedAt };
}

const PLAN_SLOT = /^[^:|]+:/;
function isPlanSlot(taskId: string): boolean {
  return PLAN_SLOT.test(taskId);
}

async function keepSpelling(
  store: LearningStore,
  opportunityId: string,
  categories: string[],
  typo: boolean,
): Promise<void> {
  for (let i = 0; i < 2; i++) {
    try {
      await store.recordSpellingError({ opportunityId, categories, typo });
      return;
    } catch {
      // retry once, then drop silently
    }
  }
}

/** Mark a task done; call only after every recordAnswer for the task resolved. */
export async function finishTask(
  store: LearningStore,
  planId: string,
  taskId: string,
): Promise<void> {
  await store.completeTask(planId, taskId);
}
