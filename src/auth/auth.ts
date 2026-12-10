export type AuthError = { status?: number; name?: string; message: string };

export type AuthPort = {
  signInWithPassword(c: {
    email: string;
    password: string;
  }): Promise<{ error: AuthError | null }>;
  resetPasswordForEmail(
    email: string,
    options: { redirectTo: string },
  ): Promise<{ error: AuthError | null }>;
  signOut(): Promise<{ error: AuthError | null }>;
};

type Outcome = "ok" | "client" | "offline" | "error";

function classify(error: AuthError | null): Outcome {
  if (!error) return "ok";
  if (error.name === "AuthRetryableFetchError" || error.status === 0) {
    return "offline";
  }
  const s = error.status;
  if (s !== undefined && s >= 400 && s <= 499 && s !== 429) return "client";
  return "error";
}

async function run(call: () => Promise<{ error: AuthError | null }>): Promise<Outcome> {
  try {
    return classify((await call()).error);
  } catch {
    return "offline";
  }
}

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

export async function signIn(
  port: AuthPort,
  email: string,
  password: string,
): Promise<"ok" | "invalid" | "offline" | "error"> {
  const e = normalize(email);
  if (!e || !password) return "invalid";
  const r = await run(() => port.signInWithPassword({ email: e, password }));
  return r === "client" ? "invalid" : r;
}

export async function requestReset(
  port: AuthPort,
  email: string,
  redirectTo: string,
): Promise<"sent" | "offline" | "error"> {
  const e = normalize(email);
  if (!e) return "sent";
  const r = await run(() => port.resetPasswordForEmail(e, { redirectTo }));
  return r === "ok" || r === "client" ? "sent" : r;
}

export async function signOut(
  port: AuthPort,
): Promise<"ok" | "offline" | "error"> {
  const r = await run(() => port.signOut());
  return r === "client" ? "error" : r;
}
