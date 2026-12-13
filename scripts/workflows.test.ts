import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string): string =>
  readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");

const ALLOWED_ACTIONS = [
  "actions/checkout@v4",
  "actions/setup-node@v4",
  "actions/upload-pages-artifact@v3",
  "actions/deploy-pages@v4",
];

const CI_ORDER = [
  "npm ci",
  "npm run lint",
  "npm run typecheck",
  "npm test",
  "npm run check:hebrew",
  "npm run check:migrations",
  "npm run build",
  "npm run check:dist",
];

/** Returns the forbidden trigger lines found in the `on:` block. */
export function badDeployTriggers(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^(push|schedule|pull_request\w*)\s*:/.test(l));
}

/** Returns the trigger names under a top-level `on:` block, or `["<inline>"]` for `on: x`. */
export function triggerNames(text: string): string[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^on\s*:/.test(l));
  if (start < 0) return [];
  if (lines[start]!.replace(/^on\s*:/, "").trim() !== "") return ["<inline>"];
  const names: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (/^\s*(#.*)?$/.test(l)) continue; // blank lines and comments do not end the block
    if (/^\S/.test(l)) break;
    const m = /^ {2}["']?([A-Za-z_]+)["']?\s*:/.exec(l);
    if (m) names.push(m[1]!);
  }
  return names;
}

export function usesLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^(-\s+)?uses:/.test(l))
    .map((l) => l.replace(/^(-\s+)?uses:\s*/, ""));
}

export function orderedIndexes(text: string, commands: string[]): number[] {
  const lines = text.split("\n").map((l) => l.trim());
  return commands.map((c) => lines.findIndex((l) => l === `- run: ${c}`));
}

const ci = read("ci.yml");
const deploy = read("deploy.yml");

describe("deploy.yml", () => {
  it("is manual only", () => {
    expect(deploy).toMatch(/^on:\n {2}workflow_dispatch:\n/m);
    expect(badDeployTriggers(deploy)).toEqual([]);
    expect(triggerNames(deploy)).toEqual(["workflow_dispatch"]);
  });

  it("lists every trigger, not only known bad ones", () => {
    expect(
      triggerNames("on:\n  workflow_dispatch:\n  workflow_run:\n    workflows: [CI]\njobs:\n"),
    ).toEqual(["workflow_dispatch", "workflow_run"]);
    expect(triggerNames("on: [push]\njobs:\n")).toEqual(["<inline>"]);
    expect(triggerNames("on:\n  workflow_dispatch:\n# note\n  workflow_run:\njobs:\n")).toEqual([
      "workflow_dispatch",
      "workflow_run",
    ]);
    expect(triggerNames('on:\n  workflow_dispatch:\n  "workflow_run":\njobs:\n')).toEqual([
      "workflow_dispatch",
      "workflow_run",
    ]);
  });

  it("detects forbidden triggers", () => {
    expect(badDeployTriggers("on:\n  push:\n    branches: [main]")).toHaveLength(1);
    expect(badDeployTriggers("on:\n  schedule:\n    - cron: x")).toHaveLength(1);
    expect(badDeployTriggers("on:\n  pull_request:")).toHaveLength(1);
  });

  it("uses public repository variables for the build", () => {
    // The build step itself, not only the preflight check, must receive both variables.
    const build = /- run: npm run build\n\s+env:\n((?:\s{10,}.*\n)+)/.exec(deploy)?.[1] ?? "";
    expect(build).toContain("VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}");
    expect(build).toContain("VITE_SUPABASE_ANON_KEY: ${{ vars.VITE_SUPABASE_ANON_KEY }}");
    expect(deploy).toContain('test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_ANON_KEY"');
  });

  it("has the pages permissions, concurrency and jobs", () => {
    expect(deploy).toContain("pages: write");
    expect(deploy).toContain("id-token: write");
    expect(deploy).toContain("group: pages");
    expect(deploy).toContain("cancel-in-progress: false");
    expect(deploy).toContain("needs: build");
    expect(deploy).toContain("name: github-pages");
    expect(deploy).toContain("path: dist");
  });

  it("runs the same checks as CI before upload", () => {
    const idx = orderedIndexes(deploy, CI_ORDER);
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    const upload = deploy.indexOf("actions/upload-pages-artifact@v3");
    expect(deploy.indexOf("npm run check:dist")).toBeLessThan(upload);
  });
});

describe("ci.yml", () => {
  it("runs on push and pull_request for main with read-only permissions", () => {
    expect(ci).toMatch(/^name: CI$/m);
    expect(ci).toMatch(/^ {2}push:\n {4}branches: \[main\]$/m);
    expect(ci).toMatch(/^ {2}pull_request:\n {4}branches: \[main\]$/m);
    expect(ci).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(ci).toContain("node-version: 22");
    expect(ci).toContain("cache: npm");
  });

  it("runs the checks in order", () => {
    const idx = orderedIndexes(ci, CI_ORDER);
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(new Set(idx).size).toBe(CI_ORDER.length);
  });
});

describe("both workflows", () => {
  it.each([
    ["ci.yml", ci],
    ["deploy.yml", deploy],
  ])("%s has no secrets, service_role or pull_request_target", (_n, text) => {
    expect(text).not.toContain("secrets.");
    expect(text).not.toContain("service_role");
    expect(text).not.toContain("pull_request_target");
  });

  it.each([
    ["ci.yml", ci],
    ["deploy.yml", deploy],
  ])("%s only uses pinned actions", (_n, text) => {
    for (const u of usesLines(text)) expect(ALLOWED_ACTIONS).toContain(u);
  });
});
