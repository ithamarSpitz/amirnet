import type { Exercise, Response } from "../content/exercise";
import type { Confidence } from "../core/fsrs";
import { grade } from "../core/grading";
import type { LearningStore } from "../data/learningStore";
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
  const slot = `${input.taskId}|${exercise.id}`;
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
    isPlanSlot(input.taskId)
  ) {
    const d = classifySpelling(exercise.acceptedAnswers, input.response.text);
    if (d !== null && d.kind === "spelling") {
      void keepSpelling(store, opportunityId, d.categories, d.typo);
    }
  }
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
