import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

// PGlite's bundled .d.ts references Emscripten ambient types that ship in
// @types/emscripten, which is not installed (tsconfig restricts "types" and the
// brief forbids extra dependencies). Minimal stand-ins keep `tsc` happy.
/* eslint-disable @typescript-eslint/no-namespace, @typescript-eslint/no-empty-object-type */
declare global {
  namespace Emscripten {
    interface FileSystemType {}
  }
  interface EmscriptenModule {}
  var FS: unknown;
}
/* eslint-enable @typescript-eslint/no-namespace, @typescript-eslint/no-empty-object-type */

export interface TestDb {
  db: PGlite;
  createUser(email: string): Promise<string>;
  asUser<T>(userId: string, sql: string, params?: unknown[]): Promise<T[]>;
  asAnon<T>(sql: string, params?: unknown[]): Promise<T[]>;
  asAdmin<T>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

const stubPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "supabase-stub.sql");

async function listMigrations(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir);
    return names.filter((n) => n.endsWith(".sql")).sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function createTestDb(options: { migrationsDir?: string } = {}): Promise<TestDb> {
  const dir = options.migrationsDir ?? path.join(process.cwd(), "supabase", "migrations");
  const db = new PGlite();
  try {
    await db.exec(await readFile(stubPath, "utf8"));
    for (const name of await listMigrations(dir)) {
      try {
        await db.exec(await readFile(path.join(dir, name), "utf8"));
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(`Migration ${name} failed: ${reason}`, { cause: err });
      }
    }
  } catch (err) {
    await db.close();
    throw err;
  }

  // Each call runs in its own transaction with `set local`, so role and
  // user never leak into the next call, even when the query throws.
  async function run<T>(
    role: string | null,
    userId: string | null,
    sql: string,
    params?: unknown[],
  ): Promise<T[]> {
    return db.transaction(async (tx) => {
      if (role) {
        await tx.exec(`set local role ${role}`);
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      }
      const res = await tx.query<T>(sql, params);
      return res.rows;
    });
  }

  return {
    db,
    async createUser(email) {
      const res = await db.query<{ id: string }>(
        "insert into auth.users (email) values ($1) returning id",
        [email],
      );
      return res.rows[0]!.id;
    },
    asUser: (userId, sql, params) => run("authenticated", userId, sql, params),
    asAnon: (sql, params) => run("anon", null, sql, params),
    asAdmin: (sql, params) => run(null, null, sql, params),
    close: () => db.close(),
  };
}
