import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = /^\d{14}_[a-z0-9_]+\.sql$/;
const IDENT = String.raw`(?:(?:public|"public")\s*\.\s*)?(?:"((?:[^"]|"")+)"|([a-z_][a-z0-9_$]*))`;

/**
 * Blank comments and the contents of string literals (single-quoted, E'' escape strings and
 * dollar-quoted bodies), keeping every index and every delimiter. What is left is SQL code
 * only, so nothing written inside a body or a comment can satisfy or hide a check.
 */
export function maskSql(sql: string): string {
  const out = sql.split("");
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end < 0 ? sql.length : end;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && sql[i + 1] === "*") {
      let depth = 1;
      let j = i + 2;
      while (j < sql.length && depth > 0) {
        if (sql[j] === "/" && sql[j + 1] === "*") {
          depth++;
          j += 2;
        } else if (sql[j] === "*" && sql[j + 1] === "/") {
          depth--;
          j += 2;
        } else {
          j++;
        }
      }
      blank(i, j);
      i = j;
    } else if (c === '"') {
      // Quoted identifier: kept as written ("" is an escaped quote).
      let j = i + 1;
      while (j < sql.length && !(sql[j] === '"' && sql[j + 1] !== '"')) j += sql[j] === '"' ? 2 : 1;
      i = j + 1;
    } else if (c === "'") {
      const escapes = /[eE]/.test(sql[i - 1] ?? "") && !/[\w$]/.test(sql[i - 2] ?? "");
      let j = i + 1;
      while (j < sql.length) {
        if (escapes && sql[j] === "\\") j += 2;
        else if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
        else if (sql[j] === "'") break;
        else j++;
      }
      blank(i + 1, Math.min(j, sql.length));
      i = j + 1;
    } else if (c === "$" && !/[\w$]/.test(sql[i - 1] ?? "")) {
      const tag = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
      if (!tag) {
        i++;
        continue;
      }
      const close = sql.indexOf(tag[0], i + tag[0].length);
      const stop = close < 0 ? sql.length : close;
      blank(i + tag[0].length, stop);
      i = close < 0 ? sql.length : close + tag[0].length;
    } else {
      i++;
    }
  }
  return out.join("");
}

/**
 * The SQL as it runs, comments removed: top-level code and the code inside dollar-quoted
 * bodies (DO blocks, functions) are kept, nested comments are blanked, and strings (single
 * quotes, and dollar quotes nested inside a body) are kept verbatim and never read as
 * comments. Used for statements that count wherever they run.
 */
export function executedSql(sql: string): string {
  const out = sql.split("");
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let body: string | null = null;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end < 0 ? sql.length : end;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && sql[i + 1] === "*") {
      let depth = 1;
      let j = i + 2;
      while (j < sql.length && depth > 0) {
        if (sql[j] === "/" && sql[j + 1] === "*") {
          depth++;
          j += 2;
        } else if (sql[j] === "*" && sql[j + 1] === "/") {
          depth--;
          j += 2;
        } else {
          j++;
        }
      }
      blank(i, j);
      i = j;
    } else if (c === '"') {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === '"' && sql[j + 1] !== '"')) j += sql[j] === '"' ? 2 : 1;
      i = j + 1;
    } else if (c === "'") {
      const escapes = /[eE]/.test(sql[i - 1] ?? "") && !/[\w$]/.test(sql[i - 2] ?? "");
      let j = i + 1;
      while (j < sql.length) {
        if (escapes && sql[j] === "\\") j += 2;
        else if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
        else if (sql[j] === "'") break;
        else j++;
      }
      i = j + 1;
    } else if (c === "$" && !/[\w$]/.test(sql[i - 1] ?? "")) {
      const tag = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i))?.[0];
      if (!tag) {
        i++;
      } else if (body === null) {
        body = tag; // a body opens: read it as code
        i += tag.length;
      } else if (tag === body) {
        body = null; // the body closes
        i += tag.length;
      } else {
        // A dollar-quoted string inside a body: verbatim, never comments.
        const close = sql.indexOf(tag, i + tag.length);
        i = close < 0 ? sql.length : close + tag.length;
      }
    } else {
      i++;
    }
  }
  return out.join("");
}

/**
 * Remove every comment, also inside strings (SQL built for EXECUTE), nested block comments
 * included. Fails closed: text that only looks like a comment inside a string goes too.
 */
function stripCommentsEverywhere(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "/" && text[i + 1] === "*") {
      let depth = 1;
      i += 2;
      while (i < text.length && depth > 0) {
        if (text[i] === "/" && text[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (text[i] === "*" && text[i + 1] === "/") {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      out += " ";
    } else if (text[i] === "-" && text[i + 1] === "-") {
      while (i < text.length && text[i] !== "\n" && text[i] !== "'") i++;
      out += " ";
    } else {
      out += text[i];
      i++;
    }
  }
  return out;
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
const DISABLE_RLS = new RegExp(
  String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${IDENT}\s+disable\s+row\s+level\s+security\b`,
  "gi",
);
const DISABLE_RLS_ANY = /\bdisable\s+row\s+level\s+security\b/i;
const CREATE_FUNCTION = /\bcreate\s+(?:or\s+replace\s+)?function\b/gi;
const FORBIDDEN = /\b(drop\s+table|truncate|drop\s+schema)\b/gi;

function functionProblems(sql: string, file: string): string[] {
  // `sql` is masked: bodies, strings and comments are blank, so a declaration runs from
  // `create function` to the first semicolon, the clauses after the body included.
  const problems: string[] = [];
  const starts = [...sql.matchAll(CREATE_FUNCTION)].map((m) => m.index);
  for (const [i, start] of starts.entries()) {
    const rest = sql.slice(start, starts[i + 1] ?? sql.length);
    const semi = rest.indexOf(";");
    const decl = semi >= 0 ? rest.slice(0, semi) : rest;
    // A fixed path only: `set search_path from current` would take the migration session's.
    // Every search_path clause must set a fixed path; one that resets it (to default,
    // from current) undoes an earlier fixed clause.
    const clauses = [...decl.matchAll(/\bset\s+search_path\b\s*(=|\bto\b|\bfrom\b)?\s*(\S*)/gi)];
    const fixed = (c: RegExpMatchArray) =>
      (c[1] === "=" || c[1]?.toLowerCase() === "to") && !/^default\b/i.test(c[2] ?? "") && c[2] !== "";
    if (
      /\bsecurity\s+definer\b/i.test(decl) &&
      (clauses.length === 0 || !clauses.every(fixed))
    ) {
      const name = /function\s+([\w."]+)/i.exec(decl)?.[1] ?? "?";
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

    const raw = readFileSync(join(dir, file), "utf8");
    const sql = maskSql(raw);
    // Tables and destructive statements count wherever they run, DO blocks included.
    const run = executedSql(raw);
    // RLS: the last top-level enable or disable for a table decides.
    const rls = new Map<string, boolean>();
    const toggles = [
      ...[...sql.matchAll(ENABLE_RLS)].map((m) => ({ at: m.index, table: identKey(m), on: true })),
      ...[...sql.matchAll(DISABLE_RLS)].map((m) => ({ at: m.index, table: identKey(m), on: false })),
    ].sort((x, y) => x.at - y.at);
    for (const tg of toggles) rls.set(tg.table, tg.on);
    for (const m of run.matchAll(CREATE_TABLE)) {
      const table = identKey(m);
      if (rls.get(table) !== true) {
        problems.push(`${file}: table ${table} lacks enable row level security`);
      }
    }
    problems.push(...functionProblems(sql, file));
    // Also with comments removed inside strings (SQL built for EXECUTE). This fails closed:
    // a string that merely mentions a destructive statement (a notice) fails too.
    const runBare = stripCommentsEverywhere(run);
    const forbidden = new Set(
      [...run.matchAll(FORBIDDEN), ...runBare.matchAll(FORBIDDEN)].map((m) =>
        (m[1] ?? "").toLowerCase().replace(/\s+/g, " "),
      ),
    );
    // Disabling RLS is never allowed, in any migration or block.
    if (DISABLE_RLS_ANY.test(run) || DISABLE_RLS_ANY.test(runBare)) problems.push(`${file}: disables row level security`);
    for (const f of forbidden) problems.push(`${file}: forbidden statement "${f}"`);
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
