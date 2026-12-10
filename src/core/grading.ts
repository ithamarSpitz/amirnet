import type { Exercise, Response } from "../content/exercise";

export function normalizeAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[‘’‛ʼ]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/[.!?]$/, "");
}

export function grade(ex: Exercise, r: Response): "correct" | "incorrect" {
  if (ex.kind !== r.kind) {
    throw new Error(`Response kind "${r.kind}" does not match exercise kind "${ex.kind}"`);
  }
  if (ex.kind === "choice" && r.kind === "choice") {
    return r.index === ex.correctIndex ? "correct" : "incorrect";
  }
  if (ex.kind === "match" && r.kind === "match") {
    const ok = ex.pairs.every((p) => r.pairs[p.english] === p.senseId);
    return ok ? "correct" : "incorrect";
  }
  if (ex.kind === "typed" && r.kind === "typed") {
    const given = normalizeAnswer(r.text);
    return ex.acceptedAnswers.some((a) => normalizeAnswer(a) === given)
      ? "correct"
      : "incorrect";
  }
  return "incorrect";
}

export function exerciseProblems(ex: Exercise): string[] {
  const problems: string[] = [];
  if (ex.evidenceType === "recall" && ex.kind !== "typed") {
    problems.push("Recall evidence requires a typed exercise; recognition never grants recall.");
  }
  if (ex.kind === "choice") {
    if (ex.options.length < 2) problems.push("A choice exercise needs at least 2 options.");
    if (!Number.isInteger(ex.correctIndex) || ex.correctIndex < 0 || ex.correctIndex >= ex.options.length) {
      problems.push("correctIndex is outside the options.");
    }
    if (ex.evidence !== null) {
      const len = ex.passage?.length ?? -1;
      const { start, end } = ex.evidence;
      if (
        ex.passage === null ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end > len ||
        start >= end
      ) {
        problems.push("Evidence offsets are outside the passage.");
      }
    }
  } else if (ex.kind === "match") {
    if (ex.pairs.length < 2) problems.push("A match exercise needs at least 2 pairs.");
    for (const p of ex.pairs) {
      if (!ex.senseIds.includes(p.senseId)) {
        problems.push(`Pair sense "${p.senseId}" is not listed in senseIds.`);
      }
    }
  }
  return problems;
}
