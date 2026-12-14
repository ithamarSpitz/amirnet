import { DEFAULT_PROFILE } from "../core/examProfile";

export type Level = 1 | 2 | 3;

export const ALGORITHM = "branch-e1";
export const FIRST_LEVEL: Level = 2;
export const NETWORK_LOSS_MS = 30_000;

export const CORE_PLAN: readonly {
  position: number;
  type: string;
  questions: number;
  minutes: number;
}[] = DEFAULT_PROFILE.core.map((s) => ({
  position: s.position,
  type: s.type,
  questions: s.questions,
  minutes: s.minutes,
}));

export interface ClosedSection {
  level: Level;
  correct: number;
  allocated: number;
}

export function nextLevel(closed: readonly ClosedSection[]): Level {
  if (closed.length === 0) return FIRST_LEVEL;
  const last = closed[closed.length - 1]?.level ?? FIRST_LEVEL;
  let correct = 0;
  let allocated = 0;
  for (const s of closed) {
    correct += s.correct;
    allocated += s.allocated;
  }
  if (allocated === 0) return last;
  const rate = correct / allocated;
  let next: number = last;
  if (rate < 0.5) next = last - 1;
  else if (rate > 0.8) next = last + 1;
  return Math.min(3, Math.max(1, next)) as Level;
}

export interface BankSection {
  id: string;
  type: string;
  level: number;
}

export function pickSection<T extends BankSection>(
  sections: readonly T[],
  type: string,
  level: number,
  exposed: ReadonlySet<string>,
): T | null {
  const matches = sections
    .filter((s) => s.type === type && s.level === level && !exposed.has(s.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return matches[0] ?? null;
}

const INVENTORY_NEEDS: Record<string, number> = {
  sentence_completion: 3,
  reading: 1,
  restatement: 2,
};

export function hasFreshInventory(
  sections: readonly BankSection[],
  exposed: ReadonlySet<string>,
): boolean {
  for (const level of [1, 2, 3]) {
    for (const [type, need] of Object.entries(INVENTORY_NEEDS)) {
      const n = sections.filter(
        (s) => s.level === level && s.type === type && !exposed.has(s.id),
      ).length;
      if (n < need) return false;
    }
  }
  return true;
}

export function canMoveOn(
  questionIds: readonly string[],
  answers: Record<string, number | null>,
): boolean {
  return questionIds.every((id) => answers[id] !== null && answers[id] !== undefined);
}

export function remainingMs(deadline: Date, serverNow: Date): number {
  return Math.max(0, deadline.getTime() - serverNow.getTime());
}

export function scaledSectionMinutes(
  plan: { questions: number; minutes: number },
  keptQuestions: number,
): number {
  return (plan.minutes * keptQuestions) / plan.questions;
}

export function readinessDeviceOk(d: { confirmedDesktop: boolean; finePointer: boolean }): boolean {
  return d.confirmedDesktop && d.finePointer;
}

export type PrimaryStatus =
  | "invalid"
  | "unanswered"
  | "assisted"
  | "undecided"
  | "independent_correct"
  | "independent_wrong";

export function primaryStatus(flags: {
  invalid?: boolean;
  unanswered?: boolean;
  assisted?: boolean;
  undecided?: boolean;
  correct?: boolean;
}): PrimaryStatus {
  if (flags.invalid) return "invalid";
  if (flags.unanswered) return "unanswered";
  if (flags.assisted) return "assisted";
  if (flags.undecided) return "undecided";
  return flags.correct ? "independent_correct" : "independent_wrong";
}

export function readinessValid(session: {
  mode: string;
  status: string;
  disqualified: readonly string[];
  closedPositions: number;
}): boolean {
  return (
    session.mode === "readiness" &&
    session.status === "finished" &&
    session.disqualified.length === 0 &&
    session.closedPositions === CORE_PLAN.length
  );
}
