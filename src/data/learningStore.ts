// The one storage interface that screens and learning services talk to.
// Implementations: in-memory (memoryStore.ts) and Supabase (S03-T3).

import type { EvidenceEvent } from "../core/mastery";
import type { UnlockEntry } from "../core/gate";
import type { TaskKind } from "../core/planner";
import type { AttemptOutcome, Confidence } from "../core/fsrs";

export type Settings = {
  examDate: string | null;
  simulationWeekday: number;
  reminderTime: string;
  setupCompletedAt: Date;
};

export type StoredTask = {
  taskId: string;
  position: number;
  kind: TaskKind;
  minutes: number;
  status: "pending" | "done";
  completedAt: Date | null;
};

export type StoredPlan = {
  id: string;
  localDay: string;
  tasks: StoredTask[];
};

export type OpportunityInput = {
  taskSlotId: string;
  attemptOrdinal: number;
  itemId: string;
  itemVersion: number;
  evidenceType: "recall" | "comprehension";
  phase: "initial" | "delayed" | "practice";
  familyId: string;
  senseIds: string[];
};

export type AttemptInput = {
  opportunityId: string;
  operationId: string;
  outcome: AttemptOutcome;
  confidence: Confidence | null;
  aided: boolean;
};

export type StoreErrorCode =
  | "not_authenticated"
  | "not_found"
  | "already_answered"
  | "operation_conflict"
  | "missing_setting"
  | "invalid_tasks"
  | "invalid_input"
  | "expired"
  | "version_conflict"
  | "active_exists"
  | "out_of_order"
  | "exposed"
  | "section_closed"
  | "not_active"
  | "offline"
  | "unknown";

export class StoreError extends Error {
  readonly code: StoreErrorCode;

  constructor(code: StoreErrorCode, message?: string) {
    super(message ?? code);
    this.name = "StoreError";
    this.code = code;
  }
}

export interface LearningStore {
  serverNow(): Promise<Date>;
  getSettings(): Promise<Settings | null>;
  saveSettings(s: {
    examDate: string | null;
    simulationWeekday: number;
    reminderTime: string;
  }): Promise<Settings>;
  getPlan(localDay: string): Promise<StoredPlan | null>;
  savePlan(tasks: { id: string; kind: TaskKind; minutes: number }[]): Promise<string>;
  completeTask(planId: string, taskId: string): Promise<void>;
  allocateOpportunity(o: OpportunityInput): Promise<string>;
  submitAttempt(a: AttemptInput): Promise<{ id: string; submittedAt: Date }>;
  listEvidenceEvents(): Promise<EvidenceEvent[]>;
  listUnlocks(): Promise<UnlockEntry[]>;
  recordUnlock(countryId: string): Promise<UnlockEntry>;
}
