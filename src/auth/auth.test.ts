import { afterEach, describe, expect, it, vi } from "vitest";
import { requestReset, signIn, signOut, type AuthError, type AuthPort } from "./auth.ts";
import { getSupabase } from "./client.ts";

function fake(error: AuthError | null | "throw") {
  const calls: unknown[][] = [];
  const reply = async () => {
    if (error === "throw") throw new TypeError("fetch failed");
    return { error };
  };
  const port: AuthPort = {
    signInWithPassword: async (c) => (calls.push([c]), reply()),
    resetPasswordForEmail: async (e, o) => (calls.push([e, o]), reply()),
    signOut: async () => (calls.push([]), reply()),
  };
  return { port, calls };
}

const err = (status: number, name?: string): AuthError => ({ status, name, message: "x" });

describe("signIn", () => {
  it("returns ok for valid credentials", async () => {
    expect(await signIn(fake(null).port, "a@b.c", "pw")).toBe("ok");
  });
  it("returns invalid for 400 regardless of account", async () => {
    const a = await signIn(fake(err(400)).port, "known@b.c", "pw");
    const b = await signIn(fake(err(400)).port, "unknown@b.c", "pw");
    expect(a).toBe("invalid");
    expect(b).toBe("invalid");
  });
  it("maps offline and error", async () => {
    expect(await signIn(fake("throw").port, "a@b.c", "pw")).toBe("offline");
    expect(await signIn(fake(err(0)).port, "a@b.c", "pw")).toBe("offline");
    expect(await signIn(fake(err(500, "AuthRetryableFetchError")).port, "a@b.c", "pw")).toBe("offline");
    expect(await signIn(fake(err(429)).port, "a@b.c", "pw")).toBe("error");
    expect(await signIn(fake({ message: "?" }).port, "a@b.c", "pw")).toBe("error");
  });
  it("trims and lower-cases; empty inputs skip the port", async () => {
    const f = fake(null);
    await signIn(f.port, "  A@B.C ", "pw");
    expect(f.calls).toEqual([[{ email: "a@b.c", password: "pw" }]]);
    expect(await signIn(f.port, "  ", "pw")).toBe("invalid");
    expect(await signIn(f.port, "a@b.c", "")).toBe("invalid");
    expect(f.calls).toHaveLength(1);
  });
});

describe("requestReset", () => {
  it.each([[null], [err(400)], [err(422)]])("sent for %j", async (e) => {
    expect(await requestReset(fake(e).port, "a@b.c", "/r")).toBe("sent");
  });
  it("error for 429 and 500", async () => {
    expect(await requestReset(fake(err(429)).port, "a@b.c", "/r")).toBe("error");
    expect(await requestReset(fake(err(500)).port, "a@b.c", "/r")).toBe("error");
  });
  it("offline when port throws", async () => {
    expect(await requestReset(fake("throw").port, "a@b.c", "/r")).toBe("offline");
  });
  it("normalizes email; empty skips port", async () => {
    const f = fake(null);
    await requestReset(f.port, " A@B.C ", "/r");
    expect(f.calls).toEqual([["a@b.c", { redirectTo: "/r" }]]);
    expect(await requestReset(f.port, "", "/r")).toBe("sent");
    expect(f.calls).toHaveLength(1);
  });
});

describe("signOut", () => {
  it("maps results", async () => {
    expect(await signOut(fake(null).port)).toBe("ok");
    expect(await signOut(fake("throw").port)).toBe("offline");
    expect(await signOut(fake(err(500)).port)).toBe("error");
  });
});

describe("getSupabase", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("returns null without configuration", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "");
    expect(getSupabase()).toBeNull();
  });
  it("creates the client once without network", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "dummy-key");
    const a = getSupabase();
    expect(a).not.toBeNull();
    expect(getSupabase()).toBe(a);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
