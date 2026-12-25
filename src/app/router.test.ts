import { describe, expect, it } from "vitest";
import { parseHash, routeToHash, type Route } from "./router";

describe("parseHash", () => {
  it("handles known and unknown hashes", () => {
    expect(parseHash("")).toEqual({ name: "today" });
    expect(parseHash("#journal")).toEqual({ name: "journal" });
    expect(parseHash("#progress")).toEqual({ name: "progress" });
    expect(parseHash("#play/abc%2F1")).toEqual({ name: "play", taskId: "abc/1" });
    expect(parseHash("#play/game%3Atiles%3Aa%2Bb")).toEqual({ name: "play", taskId: "game:tiles:a+b" });
    // Old task links for learn, check, recall and spelling tasks open the current set.
    for (const id of ["learn:a", "check:a", "recall:a", "spell:silent_letter:a+b", "transfer:silent_letter:a+b"]) {
      expect(parseHash(`#play/${encodeURIComponent(id)}`)).toEqual({ name: "set" });
    }
    expect(parseHash("#set")).toEqual({ name: "set" });
    expect(parseHash("#dictionary?q=rail%20way")).toEqual({ name: "dictionary", query: "rail way" });
    expect(parseHash("#signup")).toEqual({ name: "signup" });
    expect(parseHash("#writing")).toEqual({ name: "writing" });
    expect(parseHash("#simulation")).toEqual({ name: "simulation" });
    expect(parseHash("#readiness")).toEqual({ name: "readiness" });
    expect(parseHash("#assessment")).toEqual({ name: "assessment" });
    expect(parseHash("#play/assess")).toEqual({ name: "assessment" });
    expect(parseHash("#practice")).toEqual({ name: "practice" });
    expect(parseHash("#report")).toEqual({ name: "report", seq: null });
    expect(parseHash("#report/3")).toEqual({ name: "report", seq: 3 });
    expect(parseHash("#report/0")).toEqual({ name: "today" });
    expect(parseHash("#report/x")).toEqual({ name: "today" });
    expect(parseHash("#nope")).toEqual({ name: "today" });
  });
  it("falls back to today on malformed input", () => {
    expect(parseHash("#play/%E0%A4%A")).toEqual({ name: "today" });
    expect(parseHash("#dictionary?q=%E0%A4%A")).toEqual({ name: "today" });
    expect(parseHash("#play/")).toEqual({ name: "today" });
  });
});

describe("routeToHash", () => {
  it("writes the set route", () => {
    expect(routeToHash({ name: "set" })).toBe("#set");
  });

  const all: Route[] = [
    { name: "today" },
    { name: "journal" },
    { name: "progress" },
    { name: "dictionary", query: "rail way & co" },
    { name: "dictionary", query: "" },
    { name: "notebook" },
    { name: "assessment" },
    { name: "settings" },
    { name: "diagnosis" },
    { name: "writing" },
    { name: "play", taskId: "a/b c" },
    { name: "simulation" },
    { name: "readiness" },
    { name: "signup" },
    { name: "practice" },
    { name: "report", seq: null },
    { name: "report", seq: 12 },
  ];
  it("round-trips every route", () => {
    for (const r of all) expect(parseHash(routeToHash(r))).toEqual(r);
  });
});

describe("fixes routes", () => {
  it("parses list, new and thread", () => {
    expect(parseHash("#fixes")).toEqual({ name: "fixes", view: { kind: "list" } });
    expect(parseHash("#fixes/new")).toEqual({ name: "fixes", view: { kind: "new" } });
    expect(parseHash("#fixes/ab-12")).toEqual({ name: "fixes", view: { kind: "thread", id: "ab-12" } });
    expect(parseHash("#fixes/a%20b")).toEqual({ name: "fixes", view: { kind: "list" } });
  });
  it("round-trips", () => {
    for (const h of ["#fixes", "#fixes/new", "#fixes/ab-12"]) expect(routeToHash(parseHash(h))).toBe(h);
  });
});
