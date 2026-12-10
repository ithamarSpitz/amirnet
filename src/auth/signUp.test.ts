import { describe, expect, it } from "vitest";
import { signUp, type SignUpPort } from "./signUp.ts";

type Res = Awaited<ReturnType<SignUpPort["signUp"]>>;

function fake(res: Res | (() => Promise<Res>)) {
  const calls: { email: string; password: string }[] = [];
  const port: SignUpPort = {
    signUp: async (c) => {
      calls.push(c);
      return typeof res === "function" ? res() : res;
    },
  };
  return { port, calls };
}

describe("signUp", () => {
  it("signs in when a session comes back", async () => {
    const { port } = fake({ data: { session: {} }, error: null });
    expect(await signUp(port, "a@b.c", "12345678")).toBe("signed_in");
  });
  it("treats any non-null session as signed in, even a falsy one", async () => {
    for (const session of [false, 0, ""]) {
      const { port } = fake({ data: { session }, error: null });
      expect(await signUp(port, "a@b.c", "12345678")).toBe("signed_in");
    }
  });
  it("reports check_email when there is no session", async () => {
    const { port } = fake({ data: { session: null }, error: null });
    expect(await signUp(port, "a@b.c", "12345678")).toBe("check_email");
  });
  it("maps already registered", async () => {
    const { port } = fake({ data: null, error: { code: "user_already_exists", message: "x" } });
    expect(await signUp(port, "a@b.c", "12345678")).toBe("already_registered");
  });
  it("maps 429 to rate_limited", async () => {
    const { port } = fake({ data: null, error: { status: 429, message: "x" } });
    expect(await signUp(port, "a@b.c", "12345678")).toBe("rate_limited");
  });
  it("maps a thrown TypeError to offline", async () => {
    const { port } = fake(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await signUp(port, "a@b.c", "12345678")).toBe("offline");
  });
  it("maps other codes", async () => {
    const f = (error: NonNullable<Res["error"]>) => fake({ data: null, error }).port;
    expect(await signUp(f({ code: "weak_password", message: "x" }), "a@b.c", "12345678")).toBe("weak_password");
    expect(await signUp(f({ code: "email_address_invalid", message: "x" }), "a@b.c", "12345678")).toBe("invalid_email");
    expect(await signUp(f({ name: "AuthRetryableFetchError", message: "x" }), "a@b.c", "12345678")).toBe("offline");
    expect(await signUp(f({ status: 500, message: "x" }), "a@b.c", "12345678")).toBe("error");
  });
  it("does not call the port for a short password or bad email", async () => {
    const { port, calls } = fake({ data: { session: {} }, error: null });
    expect(await signUp(port, "a@b.c", "1234567")).toBe("weak_password");
    expect(await signUp(port, "nope", "12345678")).toBe("invalid_email");
    expect(calls).toHaveLength(0);
  });
  it("sends the email trimmed and lower-cased", async () => {
    const { port, calls } = fake({ data: { session: {} }, error: null });
    await signUp(port, "  Foo@Bar.COM ", "12345678");
    expect(calls).toEqual([{ email: "foo@bar.com", password: "12345678" }]);
  });
});
