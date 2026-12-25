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
  /** Learning-day number for this learner: 1, 2, 3... */
  seq: number;
  localDay: string;
  assessedAt: Date | null;
  tasks: StoredTask[];
};

export type LearningDaySummary = {
  seq: number;
  id: string;
  localDay: string;
  createdAt: Date;
  assessedAt: Date | null;
  pending: number;
  done: number;
};

export type PlanAttempt = {
  opportunityId: string;
  taskSlotId: string;
  itemId: string;
  familyId: string;
  senseIds: string[];
  evidenceType: "recall" | "comprehension";
  phase: "initial" | "delayed" | "practice";
  outcome: AttemptOutcome;
  confidence: Confidence | null;
  aided: boolean;
  submittedAt: Date;
};

export type SpellingSource = "study" | "spell_practice" | "spell_transfer";

export type SpellingErrorRow = {
  opportunityId: string;
  senseId: string;
  planId: string;
  localDay: string;
  source: SpellingSource;
  aided: boolean;
  categories: string[];
  typo: boolean;
};

export type SpellingErrorCount = {
  planId: string;
  source: SpellingSource;
  aided: boolean;
  typo: boolean;
  category: string;
  n: number;
};

export type SpellingErrors = {
  recent: SpellingErrorRow[];
  counts: SpellingErrorCount[];
};

export type SeenFamily = { senseId: string; familyId: string };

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
  | "not_proposed"
  | "unknown";

export class StoreError extends Error {
  readonly code: StoreErrorCode;

  constructor(code: StoreErrorCode, message?: string) {
    super(message ?? code);
    this.name = "StoreError";
    this.code = code;
  }
}

export type FixKind = "bug" | "suggestion";
export type FixStatus = "new" | "explained" | "proposed" | "approved" | "in_progress" | "done";
export type FixAuthor = "learner" | "team";
export type FixMessageKind = "comment" | "reply" | "proposal" | "approval" | "status";

export type FixReportSummary = {
  id: string;
  kind: FixKind;
  status: FixStatus;
  /** First 80 characters of the report text. */
  preview: string;
  createdAt: Date;
  updatedAt: Date;
  /** A team message newer than the last time the learner opened the thread. */
  unread: boolean;
};

export type FixMessage = {
  id: string;
  author: FixAuthor;
  kind: FixMessageKind;
  body: string;
  imagePath: string | null;
  createdAt: Date;
};

export type FixThread = {
  report: {
    id: string;
    kind: FixKind;
    body: string;
    screenshotPath: string | null;
    status: FixStatus;
    createdAt: Date;
    updatedAt: Date;
  };
  /** Oldest first. */
  messages: FixMessage[];
};

export const FIX_BODY_MAX = 4000;
export const FIX_PREVIEW_MAX = 80;
export const FIX_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const FIX_IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** File extension for an allowed image type; `invalid_input` for a wrong type or size. */
export function fixImageExtension(image: Blob): string {
  const ext = FIX_IMAGE_EXT[image.type];
  if (ext === undefined || image.size > FIX_IMAGE_MAX_BYTES) {
    throw new StoreError("invalid_input", "image must be png, jpeg or webp, up to 5 MB");
  }
  return ext;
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
  getCurrentPlan(): Promise<StoredPlan | null>;
  /** Create learning day `afterSeq + 1`; idempotent; `out_of_order` when afterSeq is stale. */
  startLearningDay(
    afterSeq: number,
    tasks: { id: string; kind: TaskKind; minutes: number }[],
  ): Promise<string>;
  getPlanBySeq(seq: number): Promise<StoredPlan | null>;
  listLearningDays(): Promise<LearningDaySummary[]>;
  markDayAssessed(planId: string): Promise<void>;
  listPlanAttempts(planId: string): Promise<PlanAttempt[]>;
  /** Every (sense, family) the learner has an attempt for, in any phase. */
  listSeenFamilies(): Promise<SeenFamily[]>;
  /**
   * Keep the categories of one wrong typed answer (never its text). Server-filled fields;
   * idempotent; `expired` once the attempt is 720 hours old; `not_found` outside a plan.
   */
  recordSpellingError(e: {
    opportunityId: string;
    categories: string[];
    typo: boolean;
  }): Promise<void>;
  /** Rows of the last 720 hours plus per-learning-day counts (expired rows only as counts). */
  listSpellingErrors(): Promise<SpellingErrors>;
  completeTask(planId: string, taskId: string): Promise<void>;
  allocateOpportunity(o: OpportunityInput): Promise<string>;
  submitAttempt(a: AttemptInput): Promise<{ id: string; submittedAt: Date }>;
  listEvidenceEvents(): Promise<EvidenceEvent[]>;
  listUnlocks(): Promise<UnlockEntry[]>;
  recordUnlock(countryId: string): Promise<UnlockEntry>;
  /** Send a bug report or suggestion; returns the report id. */
  submitFixReport(r: { kind: FixKind; body: string; screenshot?: Blob }): Promise<string>;
  /** Newest first. */
  listFixReports(): Promise<FixReportSummary[]>;
  getFixThread(id: string): Promise<FixThread>;
  /** A comment never changes the status. Needs text or an image. */
  addFixComment(id: string, body: string, image?: Blob): Promise<void>;
  /** Only from `proposed`; otherwise `not_proposed`. */
  approveFixProposal(id: string): Promise<void>;
  markFixSeen(id: string): Promise<void>;
  fixUnreadCount(): Promise<number>;
  /** A URL the browser can show for a stored image path. */
  fixImageUrl(path: string): Promise<string>;
}
