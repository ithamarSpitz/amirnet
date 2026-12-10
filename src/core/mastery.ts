// Pure sense-mastery evaluation from an evidence history (spec 05 §5.1).
// No clock reads: the caller passes `now`.

import type { AttemptOutcome, Confidence } from "./fsrs";
import { isAtLeastHoursAfter, localDay } from "./time";

export type EvidenceType = "recall" | "comprehension";

export type EvidenceEvent = {
  id: string;
  senseId: string;
  phase: "initial" | "delayed";
  evidenceType: EvidenceType;
  outcome: AttemptOutcome;
  confidence: Confidence | null;
  aided: boolean;
  itemFamilyId: string;
  itemValid: boolean;
  submittedAt: Date;
};

export type SenseState =
  | "unseen"
  | "learning"
  | "initial_evidence"
  | "delayed_due"
  | "verified"
  | "relearning";

export type SenseEvaluation = {
  state: SenseState;
  everVerifiedValid: boolean;
  nextCheckEarliest: Date | null;
};

const FIRST_DELAY_HOURS = 24;
const SECOND_DELAY_HOURS = 72;
const MS_PER_HOUR = 3_600_000;

type Cycle = {
  first: EvidenceEvent | null;
  t0: Date | null;
  d1: Date | null;
  verified: boolean;
  families: Set<string>;
};

function newCycle(): Cycle {
  return { first: null, t0: null, d1: null, verified: false, families: new Set() };
}

function isValidEvidence(e: EvidenceEvent): boolean {
  return e.outcome === "correct" && e.confidence !== "guessed" && !e.aided;
}

function isFailure(e: EvidenceEvent): boolean {
  if (e.outcome === "incorrect") return true;
  return e.outcome === "correct" && e.confidence === "guessed" && !e.aided;
}

export function evaluateSense(events: EvidenceEvent[], now: Date): SenseEvaluation {
  const sorted = events
    .filter((e) => e.itemValid && e.submittedAt.getTime() <= now.getTime())
    .sort(
      (a, b) =>
        a.submittedAt.getTime() - b.submittedAt.getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );

  let cycle = newCycle();
  let everVerifiedValid = false;
  let touched = false;

  for (const e of sorted) {
    if (isFailure(e)) {
      touched = true;
      cycle = newCycle();
      continue;
    }
    if (!isValidEvidence(e)) continue;
    touched = true;
    if (cycle.verified) continue;

    if (e.phase === "initial") {
      if (cycle.t0) continue;
      if (!cycle.first) {
        cycle.first = e;
      } else if (
        e.evidenceType !== cycle.first.evidenceType &&
        e.itemFamilyId !== cycle.first.itemFamilyId
      ) {
        cycle.t0 = e.submittedAt;
        cycle.families.add(cycle.first.itemFamilyId);
        cycle.families.add(e.itemFamilyId);
      }
      continue;
    }

    // delayed
    if (!cycle.t0 || cycle.families.has(e.itemFamilyId)) continue;
    if (!cycle.d1) {
      if (isAtLeastHoursAfter(cycle.t0, e.submittedAt, FIRST_DELAY_HOURS)) {
        cycle.d1 = e.submittedAt;
        cycle.families.add(e.itemFamilyId);
      }
    } else if (
      isAtLeastHoursAfter(cycle.d1, e.submittedAt, SECOND_DELAY_HOURS) &&
      localDay(e.submittedAt) !== localDay(cycle.d1)
    ) {
      cycle.verified = true;
      everVerifiedValid = true;
      cycle.families.add(e.itemFamilyId);
    }
  }

  if (cycle.verified) {
    return { state: "verified", everVerifiedValid, nextCheckEarliest: null };
  }
  if (!touched) {
    return { state: "unseen", everVerifiedValid, nextCheckEarliest: null };
  }
  if (!cycle.t0) {
    return {
      state: everVerifiedValid ? "relearning" : "learning",
      everVerifiedValid,
      nextCheckEarliest: null,
    };
  }
  if (cycle.d1) {
    return {
      state: "delayed_due",
      everVerifiedValid,
      nextCheckEarliest: new Date(cycle.d1.getTime() + SECOND_DELAY_HOURS * MS_PER_HOUR),
    };
  }
  const due = new Date(cycle.t0.getTime() + FIRST_DELAY_HOURS * MS_PER_HOUR);
  return {
    state: now.getTime() < due.getTime() ? "initial_evidence" : "delayed_due",
    everVerifiedValid,
    nextCheckEarliest: due,
  };
}
