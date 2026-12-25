import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ENTRY_LIMIT_BYTES, checkDist } from "./check-dist.ts";

const BASE = "/amirnet/";
const dirs: string[] = [];

function jwt(role: string): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ role })}.c2ln`;
}

function makeDist(
  html = `<script src="/amirnet/assets/x.js"></script>`,
  files: Record<string, string> = { "assets/x.js": "console.log(1)" },
): string {
  const dir = mkdtempSync(join(tmpdir(), "dist-"));
  dirs.push(dir);
  writeFileSync(join(dir, "index.html"), html);
  for (const [name, content] of Object.entries(files)) {
    const full = join(dir, name);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("checkDist", () => {
  it("passes a correct dist", () => {
    expect(checkDist(makeDist(), BASE)).toEqual([]);
  });

  it("fails when the e2e hook is in dist", () => {
    const dir = makeDist(undefined, { "assets/x.js": "window.__amirnetE2E={}" });
    expect(checkDist(dir, BASE).join("\n")).toContain("__amirnetE2E");
  });

  it("fails when index.html is missing", () => {
    const dir = makeDist();
    rmSync(join(dir, "index.html"));
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("fails a src that ignores the base", () => {
    const dir = makeDist(`<script src="/assets/x.js"></script>`);
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("checks unquoted attributes", () => {
    expect(checkDist(makeDist(`<script src=/assets/x.js></script>`), BASE)).not.toEqual([]);
    expect(checkDist(makeDist(`<script src=/amirnet/assets/y.js></script>`), BASE)).not.toEqual(
      [],
    );
    expect(checkDist(makeDist(`<script src=/amirnet/assets/x.js></script>`), BASE)).toEqual([]);
  });

  it("rejects directories and paths outside dist", () => {
    expect(checkDist(makeDist(`<link href="/amirnet/assets">`), BASE)).not.toEqual([]);
    expect(
      checkDist(makeDist(`<script src="/amirnet/../package.json"></script>`), BASE),
    ).not.toEqual([]);
  });

  it("follows symlinks before the containment check", () => {
    const outside = mkdtempSync(join(tmpdir(), "out-"));
    dirs.push(outside);
    writeFileSync(join(outside, "secret.js"), "x");
    const dir = makeDist(`<script src="/amirnet/assets/link.js"></script>`);
    symlinkSync(join(outside, "secret.js"), join(dir, "assets", "link.js"));
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("allows absolute urls", () => {
    const dir = makeDist(`<link href="https://example.com/a.css"><script src="/amirnet/assets/x.js"></script>`);
    expect(checkDist(dir, BASE)).toEqual([]);
  });

  it("fails a missing referenced asset", () => {
    const dir = makeDist(`<script src="/amirnet/assets/gone.js"></script>`);
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("fails a service_role JWT and passes an anon JWT", () => {
    const bad = makeDist(undefined, { "assets/x.js": `k="${jwt("service_role")}"` });
    expect(checkDist(bad, BASE)).not.toEqual([]);
    const ok = makeDist(undefined, { "assets/x.js": `k="${jwt("anon")}"` });
    expect(checkDist(ok, BASE)).toEqual([]);
  });

  it("fails the literal service_role", () => {
    const dir = makeDist(undefined, { "assets/x.js": `var a="service_role"` });
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("fails a Supabase secret key and passes a publishable one", () => {
    const bad = makeDist(undefined, { "assets/x.js": `var k="sb_secret_abcdefgh123"` });
    expect(checkDist(bad, BASE).some((p) => p.includes("sb_secret_"))).toBe(true);
    const ok = makeDist(undefined, { "assets/x.js": `var k="sb_publishable_abc123"` });
    // supabase-js itself names the prefix; that literal alone is not a key.
    const lib = makeDist(undefined, { "assets/x.js": "e.startsWith(`sb_secret_`)" });
    expect(checkDist(lib, BASE)).toEqual([]);
    expect(checkDist(ok, BASE)).toEqual([]);
  });

  it("decodes percent-encoded asset paths", () => {
    const dir = makeDist(`<script src="/amirnet/assets/my%20file.js"></script>`, {
      "assets/my file.js": "console.log(1)",
    });
    expect(checkDist(dir, BASE)).toEqual([]);
  });

  it("fails an env file", () => {
    const dir = makeDist(undefined, { "assets/x.js": "1", ".env.local": "A=1" });
    expect(checkDist(dir, BASE)).not.toEqual([]);
  });

  it("fails an entry chunk over the size limit and passes one at the limit", () => {
    const at = makeDist(undefined, { "assets/x.js": "a".repeat(ENTRY_LIMIT_BYTES) });
    expect(checkDist(at, BASE)).toEqual([]);
    const over = makeDist(undefined, { "assets/x.js": "a".repeat(ENTRY_LIMIT_BYTES + 1) });
    expect(checkDist(over, BASE).some((p) => p.includes("entry chunk"))).toBe(true);
  });

  it("does not count chunks index.html does not load", () => {
    const dir = makeDist(undefined, {
      "assets/x.js": "console.log(1)",
      "assets/country.js": "a".repeat(ENTRY_LIMIT_BYTES * 2),
    });
    expect(checkDist(dir, BASE)).toEqual([]);
  });
});
