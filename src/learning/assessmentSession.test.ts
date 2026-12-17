// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAssessmentSessions,
  readSession,
  removeStaleSessions,
  sessionKey,
  updateSession,
  type AssessmentSession,
} from "./assessmentSession.ts";

const make = (day: string, order: string[] = ["a"]): AssessmentSession => ({
  v: 1,
  scope: "account",
  assessmentId: "diagnosis",
  day,
  page: "p",
  order,
  index: 0,
  operationIds: {},
  results: {},
  pending: {},
  elsewhere: [],
  finished: false,
});

beforeEach(() => {
  localStorage.clear();
  clearAssessmentSessions();
});
afterEach(() => vi.restoreAllMocks());

describe("assessmentSession", () => {
  it("round-trips and does read-modify-write of the latest value", () => {
    const key = sessionKey("account", "diagnosis", "2026-12-10");
    updateSession(key, () => make("2026-12-10"));
    updateSession(key, (c) => ({ ...c!, operationIds: { a: "op" } }));
    updateSession(key, (c) => ({ ...c!, elsewhere: ["z"] }));
    const s = readSession(key);
    expect(s?.operationIds).toEqual({ a: "op" });
    expect(s?.elsewhere).toEqual(["z"]);
  });

  it("ignores broken JSON and removes stale days", () => {
    const old = sessionKey("account", "diagnosis", "2026-12-09");
    const today = sessionKey("account", "diagnosis", "2026-12-10");
    updateSession(old, () => make("2026-12-09"));
    updateSession(today, () => make("2026-12-10"));
    localStorage.setItem(today, "{nope");
    expect(readSession(today)).toBeNull();
    removeStaleSessions("account", "diagnosis", "2026-12-10");
    expect(localStorage.getItem(old)).toBeNull();
  });

  it("keeps newer progress in memory when storage starts failing after earlier writes", () => {
    const key = sessionKey("account", "diagnosis", "2026-12-10");
    updateSession(key, () => make("2026-12-10"));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    updateSession(key, (c) => ({ ...c!, operationIds: { a: "op" } }));
    updateSession(key, (c) => ({ ...c!, index: 1 }));
    const s = readSession(key);
    expect(s?.operationIds).toEqual({ a: "op" });
    expect(s?.index).toBe(1);
  });

  it("falls back to memory when storage throws, and clears everything", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const key = sessionKey("demo", "diagnosis", "2026-12-10");
    expect(() => updateSession(key, () => make("2026-12-10", ["q"]))).not.toThrow();
    expect(readSession(key)?.order).toEqual(["q"]);
    clearAssessmentSessions();
    expect(readSession(key)).toBeNull();
  });

  it("never removes the session of a learning day's assessment as stale", () => {
    const id = "day:6c1f0f7e-0000-4000-8000-000000000001";
    const key = sessionKey("account", id, "2026-12-10");
    updateSession(key, () => ({ ...make("2026-12-10"), assessmentId: id }));
    removeStaleSessions("account", id, "2026-12-12");
    expect(readSession(key)).not.toBeNull();
    const other = sessionKey("account", "diagnosis", "2026-12-10");
    updateSession(other, () => make("2026-12-10"));
    removeStaleSessions("account", "diagnosis", "2026-12-12");
    expect(readSession(other)).toBeNull();
  });
});
