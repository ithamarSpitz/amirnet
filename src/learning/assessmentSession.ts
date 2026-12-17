// A small, reusable session store for assessments (the diagnostic now, the end-of-day
// assessment later). One localStorage key per (scope, assessmentId, localDay). Broken or
// missing storage falls back to memory and never throws to the UI.

import type { Exercise, Response } from "../content/exercise";
import type { Confidence } from "../core/fsrs";
import type { DiagnosisResult } from "./diagnosis.ts";

export type AssessmentScope = "demo" | "account";

export type PendingAnswer = {
  response: Response;
  outcome: "correct" | "incorrect";
  confidence: Confidence | null;
  aided: boolean;
};

export type AssessmentSession = {
  v: 1;
  scope: AssessmentScope;
  assessmentId: string;
  day: string;
  /** Page-load id: a demo memory store lives only as long as the page. */
  page: string;
  order: string[];
  index: number;
  operationIds: Record<string, string>;
  results: Record<string, DiagnosisResult>;
  pending: Record<string, PendingAnswer>;
  /** Questions answered in another tab or device: skipped, not counted. */
  elsewhere: string[];
  finished: boolean;
  /**
   * The questions themselves, for assessments built at run time (the end-of-day one): a
   * resumed session shows exactly what was first built, whatever has been shown since.
   */
  exercises?: Exercise[];
};

const PREFIX = "amirnet.assessment.";

export const PAGE_ID: string = globalThis.crypto?.randomUUID?.() ?? String(Math.random());

const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function rawGet(key: string): string | null {
  // Memory holds a value only when the last write to storage failed, so it is newer than
  // whatever storage still has under this key.
  const mem = memory.get(key);
  if (mem !== undefined) return mem;
  try {
    const s = storage();
    if (s) return s.getItem(key);
  } catch {
    // no storage
  }
  return null;
}

function rawSet(key: string, value: string): void {
  try {
    const s = storage();
    if (s) {
      s.setItem(key, value);
      memory.delete(key);
      return;
    }
  } catch {
    // fall through to memory
  }
  memory.set(key, value);
}

function rawRemove(key: string): void {
  memory.delete(key);
  try {
    storage()?.removeItem(key);
  } catch {
    // ignore
  }
}

function rawKeys(): string[] {
  const keys = new Set<string>(memory.keys());
  try {
    const s = storage();
    if (s) {
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k !== null) keys.add(k);
      }
    }
  } catch {
    // ignore
  }
  return [...keys].filter((k) => k.startsWith(PREFIX));
}

export function sessionKey(scope: AssessmentScope, assessmentId: string, day: string): string {
  return `${PREFIX}${scope}.${assessmentId}.${day}`;
}

function isSession(v: unknown): v is AssessmentSession {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    s.v === 1 &&
    Array.isArray(s.order) &&
    typeof s.operationIds === "object" &&
    s.operationIds !== null &&
    typeof s.results === "object" &&
    s.results !== null &&
    typeof s.pending === "object" &&
    s.pending !== null &&
    Array.isArray(s.elsewhere) &&
    typeof s.index === "number"
  );
}

export function readSession(key: string): AssessmentSession | null {
  try {
    const raw = rawGet(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Read-modify-write of the latest stored value. */
export function updateSession(
  key: string,
  fn: (current: AssessmentSession | null) => AssessmentSession,
): AssessmentSession {
  const next = fn(readSession(key));
  try {
    rawSet(key, JSON.stringify(next));
  } catch {
    // ignore: the caller still gets the in-memory value
  }
  return next;
}

/** End-of-day assessments are `day:<planId>`; they belong to a learning day, not a calendar day. */
export const DAY_ASSESSMENT_PREFIX = "day:";

/**
 * Remove sessions of this scope and assessment from days before `day`. The session of a
 * learning day's assessment is never stale while that day is not assessed, so it is never
 * removed here (it resumes after midnight too).
 */
export function removeStaleSessions(scope: AssessmentScope, assessmentId: string, day: string): void {
  if (assessmentId.startsWith(DAY_ASSESSMENT_PREFIX)) return;
  const prefix = `${PREFIX}${scope}.${assessmentId}.`;
  for (const k of rawKeys()) {
    if (k.startsWith(prefix) && k.slice(prefix.length) < day) rawRemove(k);
  }
}

/** Sign-out: no other account on this browser may inherit a session. */
export function clearAssessmentSessions(): void {
  for (const k of rawKeys()) rawRemove(k);
}
