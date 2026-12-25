import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  run,
  type Deps,
  type Message,
  type OperatorClient,
  type Report,
} from "./fix-reports.ts";

const KEY = "sekret-service-key-value";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const OWNER = "99999999-9999-4999-8999-999999999999";
const dirs: string[] = [];

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "fixrep-"));
  dirs.push(d);
  return d;
}

function report(id: string, over: Partial<Report> = {}): Report {
  return {
    id,
    owner: OWNER,
    kind: "bug",
    body: `body of ${id}`,
    screenshot_path: null,
    status: "new",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    ...over,
  };
}

function msg(n: number, reportId: string, author: "learner" | "team", over: Partial<Message> = {}): Message {
  return {
    id: `m${n}`,
    seq: n,
    report_id: reportId,
    author,
    kind: author === "learner" ? "comment" : "reply",
    body: `msg ${n}`,
    image_path: null,
    created_at: `2026-12-02T10:00:0${n}Z`,
    ...over,
  };
}

function setup(reports: Report[], messages: Message[] = []) {
  const calls: string[] = [];
  const posts: unknown[] = [];
  const client: OperatorClient = {
    listReports: async () => reports,
    getReport: async (id) => reports.find((r) => r.id === id) ?? null,
    listMessages: async (id) => messages.filter((m) => !id || m.report_id === id),
    uploadImage: async (path) => {
      calls.push(`upload:${path}`);
    },
    downloadImage: async (path) => {
      calls.push(`download:${path}`);
      return new Uint8Array([1, 2, 3]);
    },
    postMessage: async (a) => {
      calls.push("post");
      posts.push(a);
      return "new-id";
    },
  };
  const out: string[] = [];
  const err: string[] = [];
  const cwd = tmp();
  const deps: Deps = {
    io: { out: (l) => out.push(l), err: (l) => err.push(l) },
    env: { SUPABASE_URL: "http://x.test", SUPABASE_SERVICE_ROLE_KEY: KEY },
    makeClient: () => client,
    cwd,
  };
  return { deps, out, err, calls, posts, cwd };
}

function png(dir: string): string {
  const p = join(dir, "shot.png");
  writeFileSync(p, Buffer.from([137, 80, 78, 71]));
  return p;
}

describe("arguments", () => {
  it("rejects unknown commands, bad ids, missing text and stray flags", async () => {
    const s = setup([report(A)]);
    expect(await run(["bogus"], s.deps)).toBe(2);
    expect(await run(["show", "nope"], s.deps)).toBe(2);
    expect(await run(["show"], s.deps)).toBe(2);
    expect(await run(["reply", A], s.deps)).toBe(2);
    expect(await run(["reply", A, "--text", "  "], s.deps)).toBe(2);
    expect(await run(["show", A, "--text", "x"], s.deps)).toBe(2);
    expect(await run(["show", A, "--nope"], s.deps)).toBe(2);
    expect(await run(["list", "--status", "weird"], s.deps)).toBe(2);
    expect(await run(["propose", A, "--text", "x"], s.deps)).toBe(2);
    expect(s.posts).toHaveLength(0);
  });

  it("reports an unknown report id", async () => {
    const s = setup([]);
    expect(await run(["show", A], s.deps)).toBe(2);
    expect(s.err.join("\n")).toContain("No report");
  });

  it("prints usage with no command and exits 1", async () => {
    const s = setup([]);
    expect(await run([], s.deps)).toBe(1);
    expect(s.out.join("\n")).toContain("Usage");
  });
});

describe("environment", () => {
  it("names the missing variable and never prints a key", async () => {
    const s = setup([report(A)]);
    s.deps.env = { SUPABASE_URL: "http://x.test" };
    expect(await run(["list"], s.deps)).toBe(1);
    const text = s.err.join("\n");
    expect(text).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(text).not.toContain("SUPABASE_URL");
    expect(text).not.toContain(KEY);
  });

  it("reads .env.operator, and the environment wins", async () => {
    const s = setup([report(A)]);
    writeFileSync(join(s.cwd, ".env.operator"), `SUPABASE_URL="http://file.test"\nSUPABASE_SERVICE_ROLE_KEY=filekey\n`);
    const seen: string[] = [];
    s.deps.env = { SUPABASE_URL: "http://env.test" };
    const inner = s.deps.makeClient;
    s.deps.makeClient = (u, k) => {
      seen.push(u, k);
      return inner(u, k);
    };
    expect(await run(["list", "--status", "all"], s.deps)).toBe(0);
    expect(seen).toEqual(["http://env.test", "filekey"]);
  });

  it("does not echo the key when the client fails", async () => {
    const s = setup([report(A)]);
    s.deps.makeClient = () => {
      throw new Error("boom");
    };
    expect(await run(["list"], s.deps)).toBe(1);
    expect(s.err.join("\n")).not.toContain(KEY);
  });
});

describe("writes", () => {
  it("propose uploads first, then posts a proposal with status proposed", async () => {
    const s = setup([report(A)]);
    const code = await run(["propose", A, "--text", "try this", "--image", png(s.cwd)], s.deps);
    expect(code).toBe(0);
    expect(s.calls[0]).toMatch(new RegExp(`^upload:${OWNER}/${A}/team/[0-9a-f-]+\\.png$`));
    expect(s.calls[1]).toBe("post");
    expect(s.posts[0]).toMatchObject({ kind: "proposal", newStatus: "proposed", reportId: A });
    expect((s.posts[0] as { imagePath: string }).imagePath).toBe((s.calls[0] ?? "").slice("upload:".length));
  });

  it("message --image uploads first and leaves the status alone", async () => {
    const s = setup([report(A)]);
    expect(await run(["message", A, "--text", "hi", "--image", png(s.cwd)], s.deps)).toBe(0);
    expect(s.calls.map((c) => c.split(":")[0])).toEqual(["upload", "post"]);
    expect(s.posts[0]).toMatchObject({ kind: "reply", newStatus: null });
  });

  it("does not post when the upload fails", async () => {
    const s = setup([report(A)]);
    const inner = s.deps.makeClient("", "");
    s.deps.makeClient = () => ({
      ...inner,
      uploadImage: async () => {
        throw new Error("denied");
      },
    });
    expect(await run(["message", A, "--text", "hi", "--image", png(s.cwd)], s.deps)).toBe(1);
    expect(s.posts).toHaveLength(0);
  });

  it("rejects a non-image file before any network call", async () => {
    const s = setup([report(A)]);
    const p = join(s.cwd, "a.txt");
    writeFileSync(p, "x");
    expect(await run(["message", A, "--text", "hi", "--image", p], s.deps)).toBe(2);
    expect(s.calls).toHaveLength(0);
  });

  it("reply posts a reply, with an optional status", async () => {
    const s = setup([report(A)]);
    expect(await run(["reply", A, "--text", "because", "--status", "explained"], s.deps)).toBe(0);
    expect(await run(["reply", A, "--text", "again"], s.deps)).toBe(0);
    expect(s.posts[0]).toMatchObject({ kind: "reply", newStatus: "explained" });
    expect(s.posts[1]).toMatchObject({ kind: "reply", newStatus: null });
    expect(await run(["reply", A, "--text", "x", "--status", "bad"], s.deps)).toBe(2);
  });

  it("status validates the value", async () => {
    const s = setup([report(A)]);
    expect(await run(["status", A, "finished"], s.deps)).toBe(2);
    expect(await run(["status", A], s.deps)).toBe(2);
    expect(s.posts).toHaveLength(0);
    expect(await run(["status", A, "in_progress", "--text", "started"], s.deps)).toBe(0);
    expect(s.posts[0]).toMatchObject({ kind: "status", newStatus: "in_progress", body: "started" });
    expect(await run(["status", A, "done"], s.deps)).toBe(0);
    expect(s.posts[1]).toMatchObject({ kind: "status", newStatus: "done", body: "" });
  });
});

describe("list", () => {
  const reports = [
    report(A, { status: "new", created_at: "2026-12-01T10:00:00Z" }),
    report(B, { status: "explained", created_at: "2026-12-02T10:00:00Z" }),
    report(C, { status: "explained", created_at: "2026-12-03T10:00:00Z" }),
  ];
  const messages = [
    msg(1, B, "team"),
    msg(2, B, "learner"), // unanswered
    msg(1, C, "learner"),
    msg(2, C, "team"), // answered
  ];

  it("defaults to new reports plus unanswered learner comments", async () => {
    const s = setup(reports, messages);
    expect(await run(["list"], s.deps)).toBe(0);
    const text = s.out.join("\n");
    expect(text).toContain(A);
    expect(text).toContain(B);
    expect(text).not.toContain(C);
  });

  it("filters by status and shows all", async () => {
    const s = setup(reports, messages);
    await run(["list", "--status", "explained"], s.deps);
    expect(s.out.join("\n")).not.toContain(A);
    expect(s.out.join("\n")).toContain(C);
    s.out.length = 0;
    await run(["list", "--status", "all"], s.deps);
    const text = s.out.join("\n");
    expect([A, B, C].every((id) => text.includes(id))).toBe(true);
  });
});

describe("show and download", () => {
  it("shows the report and its thread", async () => {
    const s = setup([report(A)], [msg(1, A, "learner"), msg(2, A, "team")]);
    expect(await run(["show", A], s.deps)).toBe(0);
    const text = s.out.join("\n");
    expect(text).toContain("body of " + A);
    expect(text.indexOf("msg 1")).toBeLessThan(text.indexOf("msg 2"));
  });

  it("downloads the screenshot and thread images and prints the paths", async () => {
    const s = setup(
      [report(A, { screenshot_path: `${OWNER}/${A}/s.png` })],
      [msg(1, A, "team", { image_path: `${OWNER}/${A}/team/x.png` })],
    );
    const out = join(s.cwd, "dl");
    expect(await run(["download", A, "--out", out], s.deps)).toBe(0);
    expect(readdirSync(out).sort()).toEqual(["01-team-x.png", "screenshot.png"]);
    expect(s.out).toContain(join(out, "screenshot.png"));
    expect(readFileSync(join(out, "screenshot.png"))).toEqual(Buffer.from([1, 2, 3]));
  });

  it("defaults to fix-downloads/<id>/", async () => {
    const s = setup([report(A, { screenshot_path: `${OWNER}/${A}/s.png` })]);
    await run(["download", A], s.deps);
    expect(readdirSync(join(s.cwd, "fix-downloads", A))).toEqual(["screenshot.png"]);
  });
});

describe("isolation", () => {
  it("is not imported from src/ and is gitignored for downloads", () => {
    const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => /\.(ts|tsx)$/.test(f));
    const offenders = files.filter((f) => /from\s+["'][^"']*scripts\/fix-reports(\.ts)?["']|import\(["'][^"']*scripts\/fix-reports/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
    expect(readFileSync(".gitignore", "utf8")).toContain("fix-downloads/");
  });
});
