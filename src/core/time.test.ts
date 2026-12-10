import { describe, expect, it } from "vitest";
import {
  STUDY_TZ,
  SERVICE_PERIOD_LAST_DAY,
  elapsedHours,
  isAtLeastHoursAfter,
  isServicePeriod,
  localDay,
  nextLocalMidnight,
} from "./time";

const d = (s: string) => new Date(s);

describe("constants", () => {
  it("exposes the study zone and last service day", () => {
    expect(STUDY_TZ).toBe("Asia/Jerusalem");
    expect(SERVICE_PERIOD_LAST_DAY).toBe("2027-01-31");
  });
});

describe("localDay", () => {
  it("rolls over at Israel midnight in winter", () => {
    expect(localDay(d("2026-12-25T22:30:00Z"))).toBe("2026-12-26");
    expect(localDay(d("2026-12-25T21:59:59Z"))).toBe("2026-12-25");
  });
  it("rolls over at Israel midnight in summer time", () => {
    expect(localDay(d("2027-03-26T21:00:00Z"))).toBe("2027-03-27");
    expect(localDay(d("2027-03-26T20:59:59Z"))).toBe("2027-03-26");
  });
  it("accepts another zone", () => {
    expect(localDay(d("2026-12-25T22:30:00Z"), "UTC")).toBe("2026-12-25");
  });
});

describe("nextLocalMidnight", () => {
  it("returns the next winter midnight", () => {
    expect(nextLocalMidnight(d("2026-12-26T08:00:00Z")).toISOString()).toBe("2026-12-26T22:00:00.000Z");
  });
  it("is correct on the DST day (23 hour day)", () => {
    expect(nextLocalMidnight(d("2027-03-26T08:00:00Z")).toISOString()).toBe("2027-03-26T21:00:00.000Z");
  });
  it("is strictly after an instant exactly at midnight", () => {
    expect(nextLocalMidnight(d("2026-12-25T22:00:00Z")).toISOString()).toBe("2026-12-26T22:00:00.000Z");
  });
  it("handles the instant just before midnight", () => {
    expect(nextLocalMidnight(d("2026-12-26T21:59:59.999Z")).toISOString()).toBe("2026-12-26T22:00:00.000Z");
  });
  it("handles the day before DST starts", () => {
    expect(nextLocalMidnight(d("2027-03-25T12:00:00Z")).toISOString()).toBe("2027-03-25T22:00:00.000Z");
  });
  it("handles the end-of-DST day (25 hour day)", () => {
    expect(nextLocalMidnight(d("2026-10-25T05:00:00Z")).toISOString()).toBe("2026-10-25T22:00:00.000Z");
  });
});

describe("elapsed time", () => {
  it("computes signed elapsed hours", () => {
    expect(elapsedHours(d("2026-12-26T00:00:00Z"), d("2026-12-26T06:00:00Z"))).toBe(6);
    expect(elapsedHours(d("2026-12-26T06:00:00Z"), d("2026-12-26T00:00:00Z"))).toBe(-6);
  });
  it("requires the full window", () => {
    const t0 = d("2026-12-26T10:00:00Z");
    expect(isAtLeastHoursAfter(t0, d("2026-12-27T09:59:59Z"), 24)).toBe(false);
    expect(isAtLeastHoursAfter(t0, d("2026-12-27T10:00:00Z"), 24)).toBe(true);
  });
  it("counts real hours across the 2027-03-26 DST change", () => {
    // 00:30 local on 2027-03-26 (UTC+2), before the 02:00 -> 03:00 jump.
    const t0 = d("2027-03-25T22:30:00Z");
    // 00:30 local on 2027-03-27 (UTC+3): same wall-clock time a day later,
    // but the transition removed an hour, so only 23 real hours passed.
    const sameWallClockNextDay = d("2027-03-26T21:30:00Z");
    expect(localDay(t0)).toBe("2027-03-26");
    expect(localDay(sameWallClockNextDay)).toBe("2027-03-27");
    expect(elapsedHours(t0, sameWallClockNextDay)).toBe(23);
    expect(isAtLeastHoursAfter(t0, sameWallClockNextDay, 24)).toBe(false);
    // 24 real hours later is 01:30 local on 2027-03-27.
    const real24 = d("2027-03-26T22:30:00Z");
    expect(elapsedHours(t0, real24)).toBe(24);
    expect(isAtLeastHoursAfter(t0, real24, 24)).toBe(true);
    expect(isAtLeastHoursAfter(t0, d("2027-03-26T22:29:59Z"), 24)).toBe(false);
  });
});

describe("isServicePeriod", () => {
  it("includes the last day and excludes the next", () => {
    expect(isServicePeriod("2027-01-31")).toBe(true);
    expect(isServicePeriod("2027-02-01")).toBe(false);
    expect(isServicePeriod("2026-12-10")).toBe(true);
  });
});
