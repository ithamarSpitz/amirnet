// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness.ts";

const FIXTURE = `
create table public.notes (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users (id),
  body text not null
);
alter table public.notes enable row level security;
create policy notes_owner_select on public.notes
  for select to authenticated using (owner = auth.uid());
revoke all on public.notes from anon, authenticated, service_role;
grant select on public.notes to authenticated;

create function public.add_note(p_body text) returns void
language sql security definer set search_path = public
as $$ insert into public.notes (owner, body) values (auth.uid(), p_body) $$;
revoke all on function public.add_note(text) from public, anon;
grant execute on function public.add_note(text) to authenticated;
`;

let dir: string;
let t: TestDb | undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "amirnet-mig-"));
  t = undefined;
});

afterEach(async () => {
  await t?.close();
  await rm(dir, { recursive: true, force: true });
});

describe("createTestDb", () => {
  it("isolates rows per user and rejects anon", async () => {
    await writeFile(path.join(dir, "001_notes.sql"), FIXTURE);
    t = await createTestDb({ migrationsDir: dir });
    const a = await t.createUser("a@example.com");
    const b = await t.createUser("b@example.com");
    await t.asUser(a, "select public.add_note($1)", ["from a"]);
    await t.asUser(b, "select public.add_note($1)", ["from b"]);
    expect(await t.asUser(a, "select body from public.notes")).toEqual([{ body: "from a" }]);
    expect(await t.asUser(b, "select body from public.notes")).toEqual([{ body: "from b" }]);
    await expect(t.asAnon("select * from public.notes")).rejects.toThrow(/permission denied/);
    await expect(
      t.asUser(a, "insert into public.notes (owner, body) values ($1, 'x')", [a]),
    ).rejects.toThrow(/permission denied/);
  });

  it("copies Supabase default grants for tables without a revoke", async () => {
    await writeFile(path.join(dir, "001_open.sql"), "create table public.open_t (x int);");
    t = await createTestDb({ migrationsDir: dir });
    await expect(t.asAnon("select * from public.open_t")).resolves.toEqual([]);
  });

  it("rejects with the filename on a broken migration", async () => {
    await writeFile(path.join(dir, "001_ok.sql"), "create table public.ok_t (x int);");
    await writeFile(path.join(dir, "002_broken.sql"), "create tabel nope (;");
    await expect(createTestDb({ migrationsDir: dir })).rejects.toThrow(/002_broken\.sql/);
  });

  it("does not leak role or user after a failed call", async () => {
    await writeFile(path.join(dir, "001_notes.sql"), FIXTURE);
    t = await createTestDb({ migrationsDir: dir });
    const a = await t.createUser("a@example.com");
    await expect(t.asUser(a, "select * from nonexistent_table")).rejects.toThrow();
    expect(await t.asAdmin("select current_user as u")).toEqual([{ u: "postgres" }]);
    expect(await t.asAdmin("select auth.uid() as id")).toEqual([{ id: null }]);
  });

  it("succeeds with only the stub when the directory is missing", async () => {
    t = await createTestDb({ migrationsDir: path.join(dir, "missing") });
    const rows = await t.asAdmin<{ n: string }>(
      "select count(*)::text as n from information_schema.tables where table_schema = 'public'",
    );
    expect(rows).toEqual([{ n: "0" }]);
  });
});
