import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HEBREW = /\p{Script=Hebrew}/u;

export function isAllowedHebrewPath(path: string): boolean {
  if (path.startsWith("src/locales/he/")) return true;
  if (path.startsWith("content/")) {
    return path.split("/").slice(1, -1).includes("he");
  }
  return false;
}

export function findHebrewViolations(
  files: { path: string; content: string }[],
): { path: string; line: number }[] {
  const result: { path: string; line: number }[] = [];
  for (const file of files) {
    if (isAllowedHebrewPath(file.path)) continue;
    const lines = file.content.split("\n");
    const index = lines.findIndex((l) => HEBREW.test(l));
    if (index >= 0) result.push({ path: file.path, line: index + 1 });
  }
  return result;
}

function isBinary(path: string): boolean {
  const fd = openSync(path, "r");
  try {
    const buf = Buffer.alloc(8192);
    const n = readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n).includes(0);
  } finally {
    closeSync(fd);
  }
}

function main(): void {
  const out = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  const paths = [...new Set(out.split("\0").filter(Boolean))];
  const files: { path: string; content: string }[] = [];
  for (const path of paths) {
    if (!existsSync(path) || isBinary(path)) continue;
    files.push({ path, content: readFileSync(path, "utf8") });
  }
  const violations = findHebrewViolations(files);
  for (const v of violations) console.log(`${v.path}:${v.line}`);
  process.exit(violations.length > 0 ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
