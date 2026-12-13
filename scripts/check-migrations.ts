import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = /^\d{14}_[a-z0-9_]+\.sql$/;
const IDENT = String.raw`(?:(?:public|"public")\s*\.\s*)?(?:"((?:[^"]|"")+)"|([a-z_][a-z0-9_$]*))`;

/**
 * Blank the contents of single-quoted strings (keeping every index), so neither a semicolon
 * nor a `set search_path` inside a string body counts. `''` stays inside a string; in an
 * escape string (E'...') a backslash also escapes the next character.
 */
function maskStrings(text: string): string {
  const out = text.split("");
  let i = 0;
  while (i < text.length) {
    if (text[i] !== "'") {
      i++;
      continue;
    }
    const escapes = i > 0 && /[eE]/.test(text[i - 1] ?? "") && !/[\w$]/.test(text[i - 2] ?? "");
    let j = i + 1;
    for (; j < text.length; j++) {
      const c = text[j];
      if (escapes && c === "\\") {
        out[j] = " ";
        if (j + 1 < text.length) out[j + 1] = " ";
        j++;
      } else if (c === "'" && text[j + 1] === "'") {
        out[j] = " ";
        out[j + 1] = " ";
        j++;
      } else if (c === "'") {
        break;
      } else {
        out[j] = " ";
      }
    }
    i = j + 1;
  }
  return out.join("");
}

// Quoted identifiers keep their case; unquoted ones fold to lower case, as in Postgres.
function identKey(m: RegExpMatchArray): string {
  return m[1]?.replace(/""/g, '"') ?? (m[2] ?? "").toLowerCase();
}
const CREATE_TABLE = new RegExp(
  String.raw`\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${IDENT}`,
  "gi",
);
const ENABLE_RLS = new RegExp(
  String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${IDENT}\s+enable\s+row\s+level\s+security\b`,
  "gi",
);
const CREATE_FUNCTION = /\bcreate\s+(?:or\s+replace\s+)?function\b/gi;
const DOLLAR_TAG = /\$[A-Za-z0-9_]*\$/;
const FORBIDDEN = /\b(drop\s+table|truncate|drop\s+schema)\b/gi;

function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

function functionProblems(sql: string, file: string): string[] {
  const problems: string[] = [];
  const starts = [...sql.matchAll(CREATE_FUNCTION)].map((m) => m.index);
  for (const [i, start] of starts.entries()) {
    // Never read past the next function, so one function cannot borrow another's settings.
    const rest = sql.slice(start, starts[i + 1] ?? sql.length);
    // A body without dollar quotes (SQL-standard) ends at its first semicolon outside strings.
    const tag = DOLLAR_TAG.exec(rest);
    const beforeTag = maskStrings(tag ? rest.slice(0, tag.index) : rest);
    const open = tag && !beforeTag.includes(";") ? tag : null;
    let header: string;
    let trailer = "";
    if (open) {
      header = beforeTag;
      const afterOpen = rest.slice(open.index + open[0].length);
      const close = afterOpen.indexOf(open[0]);
      if (close >= 0) {
        const after = maskStrings(afterOpen.slice(close + open[0].length));
        const semi = after.indexOf(";");
        trailer = semi >= 0 ? after.slice(0, semi) : after;
      }
    } else {
      const masked = maskStrings(rest);
      const semi = masked.indexOf(";");
      header = semi >= 0 ? masked.slice(0, semi) : masked;
    }
    const decl = `${header} ${trailer}`;
    if (/\bsecurity\s+definer\b/i.test(decl) && !/\bset\s+search_path\b/i.test(decl)) {
      const name = /function\s+([\w."]+)/i.exec(rest)?.[1] ?? "?";
      problems.push(`${file}: security definer function ${name} lacks set search_path`);
    }
  }
  return problems;
}

export function checkMigrations(dir: string): string[] {
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".sql") && statSync(join(dir, f)).isFile())
        .sort()
    : [];
  if (files.length === 0) return ["no migrations found"];

  const problems: string[] = [];
  const versions = new Map<string, string>();
  for (const file of files) {
    if (!NAME.test(file)) {
      problems.push(`${file}: name must match ^\\d{14}_[a-z0-9_]+\\.sql$`);
    }
    const version = file.split("_")[0] ?? file;
    const prior = versions.get(version);
    if (prior !== undefined) {
      problems.push(`${file}: duplicate version ${version} (also ${prior})`);
    } else {
      versions.set(version, file);
    }

    const sql = stripComments(readFileSync(join(dir, file), "utf8"));
    const rls = new Set<string>();
    for (const m of sql.matchAll(ENABLE_RLS)) rls.add(identKey(m));
    for (const m of sql.matchAll(CREATE_TABLE)) {
      const table = identKey(m);
      if (!rls.has(table)) {
        problems.push(`${file}: table ${table} lacks enable row level security`);
      }
    }
    problems.push(...functionProblems(sql, file));
    for (const m of sql.matchAll(FORBIDDEN)) {
      problems.push(`${file}: forbidden statement "${m[1]?.toLowerCase().replace(/\s+/g, " ")}"`);
    }
  }
  return problems;
}

function main(): void {
  const problems = checkMigrations("supabase/migrations");
  if (problems.length > 0) {
    for (const p of problems) console.log(p);
    process.exit(1);
  }
  console.log("check:migrations OK");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
