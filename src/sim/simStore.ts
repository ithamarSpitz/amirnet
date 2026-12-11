// The one port the app uses to reach the simulation vault (DEC-31, DEC-27).
// Rules live in supabase/migrations/20261214000100_simulations.sql; the memory store
// copies them exactly.

export type SimMode = "practice" | "readiness";
export type SimStatus = "active" | "finished" | "abandoned";
export type SimCloseReason = "answered" | "expired";
export type SimOutcome = "correct" | "incorrect";
export type SimDisqualifier =
  "network_loss" | "device" | "aid" | "exposure" | "pause";

export type SimSessionRow = {
  id: string;
  mode: SimMode;
  profileId: string;
  profileVersion: number;
  bankVersion: number;
  algorithm: string;
  startedAt: Date;
  finishedAt: Date | null;
  status: SimStatus;
  pausedAt: Date | null;
  pausedRemainingMs: number | null;
  disqualified: string[];
};

export type SimSectionRow = {
  position: number;
  sectionId: string;
  sectionType: string;
  level: number;
  minutes: number;
  openedAt: Date;
  deadlineAt: Date;
  closedAt: Date | null;
  closeReason: SimCloseReason | null;
};

export type SimAnswerRow = {
  position: number;
  questionId: string;
  choice: number | null;
  outcome: SimOutcome | null;
  flagged: boolean;
  savedAt: Date;
};

export type SimSessionFull = SimSessionRow & {
  sections: SimSectionRow[];
  answers: SimAnswerRow[];
};

export type SimStartInput = {
  mode: SimMode;
  profileId: string;
  profileVersion: number;
  bankVersion: number;
  algorithm: string;
};

export type SimOpenSectionInput = {
  sessionId: string;
  position: number;
  sectionId: string;
  sectionType: string;
  level: number;
  minutes: number;
};

export type SimSaveAnswerInput = {
  sessionId: string;
  position: number;
  questionId: string;
  choice: number | null;
  outcome: SimOutcome | null;
  flagged: boolean;
};

export interface SimStore {
  serverNow(): Promise<Date>;
  start(input: SimStartInput): Promise<{ id: string; startedAt: Date }>;
  openSection(
    input: SimOpenSectionInput,
  ): Promise<{ openedAt: Date; deadlineAt: Date }>;
  saveAnswer(input: SimSaveAnswerInput): Promise<{ savedAt: Date }>;
  closeSection(id: string, position: number): Promise<SimCloseReason>;
  pause(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  disqualify(id: string, reason: string): Promise<void>;
  finish(id: string, abandon: boolean): Promise<void>;
  getActive(): Promise<SimSessionFull | null>;
  /** Newest first. */
  listSessions(): Promise<SimSessionFull[]>;
  exposedSectionIds(): Promise<Set<string>>;
}
