import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkMigrations } from "./check-migrations.ts";

const dirs: string[] = [];

function make(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "mig-"));
  dirs.push(dir);
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

const TABLE = "create table public.t (id int);\nalter table public.t enable row level security;\n";
const A = "20261211000100_a.sql";
const B = "20261211000200_b.sql";

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("checkMigrations", () => {
  it("passes a valid pair", () => {
    const dir = make({ [A]: TABLE, [B]: "create table u (id int);\nALTER TABLE public.u ENABLE ROW LEVEL SECURITY;" });
    expect(checkMigrations(dir)).toEqual([]);
  });

  it("fails on a missing or empty directory", () => {
    expect(checkMigrations(join(tmpdir(), "does-not-exist-mig"))).toEqual(["no migrations found"]);
    expect(checkMigrations(make({ "notes.txt": "x" }))).toEqual(["no migrations found"]);
  });

  it("ignores subdirectories", () => {
    const dir = make({ [A]: TABLE });
    mkdirSync(join(dir, "sub.sql"));
    expect(checkMigrations(dir)).toEqual([]);
  });

  it("fails a bad file name", () => {
    const problems = checkMigrations(make({ "1_init.sql": TABLE }));
    expect(problems.some((p) => p.startsWith("1_init.sql"))).toBe(true);
  });

  it("fails duplicate versions", () => {
    const problems = checkMigrations(
      make({ "20261211000100_a.sql": TABLE, "20261211000100_b.sql": "select 1;" }),
    );
    expect(problems.some((p) => p.includes("duplicate version"))).toBe(true);
  });

  it("requires row level security on created tables", () => {
    const bad = checkMigrations(make({ [A]: "create table public.t (id int);" }));
    expect(bad).toHaveLength(1);
    expect(bad[0]).toContain(A);
    expect(checkMigrations(make({ [A]: TABLE }))).toEqual([]);
  });

  it("requires search_path on security definer functions", () => {
    const fn = (extra: string) =>
      `create or replace function public.f() returns int language sql security definer ${extra} as $$ select 1 $$;`;
    expect(checkMigrations(make({ [A]: fn("") }))).toHaveLength(1);
    expect(checkMigrations(make({ [A]: fn("set search_path = public, pg_temp") }))).toEqual([]);
    expect(
      checkMigrations(make({ [A]: "create function g() returns int language sql as $$ select 1 $$;" })),
    ).toEqual([]);
  });

  it("keeps the case of quoted table names", () => {
    const sql = 'create table public."Foo" (id int);\nalter table public.foo enable row level security;\n';
    expect(checkMigrations(make({ [A]: sql }))).toHaveLength(1);
    const ok = 'create table public."Foo" (id int);\nalter table public."Foo" enable row level security;\n';
    expect(checkMigrations(make({ [A]: ok }))).toEqual([]);
  });

  it("reads names with dollar signs and escaped quotes whole", () => {
    const sql = 'create table public.a$b (id int);\nalter table public.a enable row level security;\n';
    expect(checkMigrations(make({ [A]: sql }))).toHaveLength(1);
    const q = 'create table public."x""y" (id int);\nalter table public."x""y" enable row level security;\n';
    expect(checkMigrations(make({ [A]: q }))).toEqual([]);
  });

  it("reads past semicolons inside quoted bodies and quoted public", () => {
    const fn =
      "create function public.f() returns int language sql as 'select 1; select 2' security definer;";
    expect(checkMigrations(make({ [A]: fn }))).toHaveLength(1);
    const t = 'create table "public" . t (id int);\nalter table public.t enable row level security;\n';
    expect(checkMigrations(make({ [A]: t }))).toEqual([]);
  });

  it("ignores semicolons and search_path inside escape strings and quoted bodies", () => {
    const esc =
      "create function public.f() returns text language sql as E'select \\'; x' security definer;";
    expect(checkMigrations(make({ [A]: esc }))).toHaveLength(1);
    const inBody =
      "create function public.g() returns void language sql security definer as 'set search_path = public';";
    expect(checkMigrations(make({ [A]: inBody }))).toHaveLength(1);
    const ok =
      "create function public.h() returns void language sql security definer set search_path = public as 'select 1; select 2';";
    expect(checkMigrations(make({ [A]: ok }))).toEqual([]);
  });

  it("is not fooled by comment markers or dollar tags inside quoted bodies", () => {
    const comment =
      "create function public.f() returns text language sql as 'select ''--''' security definer;";
    expect(checkMigrations(make({ [A]: comment }))).toHaveLength(1);
    const dollar =
      "create function public.g() returns text language sql as 'select ''$$''' security definer;";
    expect(checkMigrations(make({ [A]: dollar }))).toHaveLength(1);
    const body =
      "create function public.h() returns void language plpgsql security definer as $fn$\n" +
      "begin perform 'set search_path = public'; end; $fn$;";
    expect(checkMigrations(make({ [A]: body }))).toHaveLength(1);
  });

  it("finds destructive statements inside DO blocks and dynamic SQL", () => {
    const doBlock = "do $$ begin truncate public.t; end $$;";
    expect(checkMigrations(make({ [A]: doBlock }))).toHaveLength(1);
    const dynamic = "do $$ begin execute 'drop table public.t'; end $$;";
    expect(checkMigrations(make({ [A]: dynamic }))).toHaveLength(1);
    expect(checkMigrations(make({ [A]: "-- truncate is not used here\nselect 1;" }))).toEqual([]);
  });

  it("reads DO blocks verbatim for tables and destructive statements", () => {
    const notice = "do $$ begin raise notice $n$ -- $n$; truncate public.t; end $$;";
    expect(checkMigrations(make({ [A]: notice }))).toHaveLength(1);
    const table = "do $$ begin create table public.t (id int); end $$;";
    expect(checkMigrations(make({ [A]: table }))).toHaveLength(1);
  });

  it("needs top-level RLS and sees destructive statements split by comments", () => {
    const fakeRls =
      "create table public.t (id int);\ndo $$ begin raise notice 'alter table public.t enable row level security'; end $$;";
    expect(checkMigrations(make({ [A]: fakeRls }))).toHaveLength(1);
    const split = "do $$ begin drop /* x */ table public.t; end $$;";
    expect(checkMigrations(make({ [A]: split }))).toHaveLength(1);
  });

  it("reads executed SQL: nested comments, comment-only mentions, RLS toggles", () => {
    const nested = "do $$ begin drop /* a /* b */ c */ table public.t; end $$;";
    expect(checkMigrations(make({ [A]: nested }))).toHaveLength(1);
    const mention = "do $$ begin -- never truncate here\n perform 1; end $$;";
    expect(checkMigrations(make({ [A]: mention }))).toEqual([]);
    const toggled =
      "create table public.t (id int);\nalter table public.t enable row level security;\n" +
      "alter table public.t disable row level security;\n";
    expect(checkMigrations(make({ [A]: toggled }))).toHaveLength(2);
  });

  it("forbids disabling RLS anywhere, a non-fixed search_path, and split EXECUTE drops", () => {
    const inDo = "do $$ begin alter table public.x disable row level security; end $$;";
    expect(checkMigrations(make({ [A]: inDo }))).toHaveLength(1);
    const fromCurrent =
      "create function public.f() returns int language sql security definer set search_path from current as $$ select 1 $$;";
    expect(checkMigrations(make({ [A]: fromCurrent }))).toHaveLength(1);
    const exec = "do $$ begin execute 'drop /* x */ table public.t'; end $$;";
    expect(checkMigrations(make({ [A]: exec }))).toHaveLength(1);
  });

  it("rejects search_path to default and comment-split statements in EXECUTE strings", () => {
    const toDefault =
      "create function public.f() returns int language sql security definer set search_path to default as $$ select 1 $$;";
    expect(checkMigrations(make({ [A]: toDefault }))).toHaveLength(1);
    const eqDefault =
      "create function public.f() returns int language sql security definer set search_path = DEFAULT as $$ select 1 $$;";
    expect(checkMigrations(make({ [A]: eqDefault }))).toHaveLength(1);
    const nestedExec = "do $$ begin execute 'drop /* a /* b */ c */ table public.t'; end $$;";
    expect(checkMigrations(make({ [A]: nestedExec }))).toHaveLength(1);
    const splitRls =
      "do $$ begin execute 'alter table public.x disable /* x */ row level security'; end $$;";
    expect(checkMigrations(make({ [A]: splitRls }))).toHaveLength(1);
  });

  it("fails when a later search_path clause resets a fixed one", () => {
    const twice =
      "create function public.f() returns int language sql security definer set search_path = public set search_path to default as $$ select 1 $$;";
    expect(checkMigrations(make({ [A]: twice }))).toHaveLength(1);
  });

  it("ends a SQL-standard body at its semicolon", () => {
    const sql =
      "create function public.f() returns int language sql security definer return 1;\n" +
      "set search_path = public;\ndo $$ begin end $$;";
    expect(checkMigrations(make({ [A]: sql }))).toHaveLength(1);
  });

  it("does not credit one function with a later function's search_path", () => {
    const sql =
      "create function public.f() returns int language sql security definer return 1;\n" +
      "create function public.g() returns int language sql security definer " +
      "set search_path = public, pg_temp as $$ select 1 $$;";
    const bad = checkMigrations(make({ [A]: sql }));
    expect(bad).toHaveLength(1);
    expect(bad[0]).toContain("public.f");
  });

  it("ignores commented drop table but flags a real one", () => {
    expect(checkMigrations(make({ [A]: "-- drop table x;\n/* truncate y; */\nselect 1;" }))).toEqual([]);
    expect(checkMigrations(make({ [A]: "DROP TABLE x;" }))).toHaveLength(1);
    expect(checkMigrations(make({ [A]: "truncate x;" }))).toHaveLength(1);
    expect(checkMigrations(make({ [A]: "drop schema s;" }))).toHaveLength(1);
  });
});
