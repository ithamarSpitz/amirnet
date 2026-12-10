export type SignUpPort = {
  signUp(c: { email: string; password: string }): Promise<{
    data: { session: unknown } | null;
    error: { status?: number; name?: string; code?: string; message: string } | null;
  }>;
};

export const MIN_PASSWORD_LENGTH = 8;

export type SignUpResult =
  | "signed_in"
  | "check_email"
  | "already_registered"
  | "invalid_email"
  | "weak_password"
  | "rate_limited"
  | "offline"
  | "error";

export async function signUp(
  port: SignUpPort,
  email: string,
  password: string,
): Promise<SignUpResult> {
  const e = email.trim().toLowerCase();
  if (password.length < MIN_PASSWORD_LENGTH) return "weak_password";
  if (!e.includes("@")) return "invalid_email";
  let res: Awaited<ReturnType<SignUpPort["signUp"]>>;
  try {
    res = await port.signUp({ email: e, password });
  } catch {
    return "offline";
  }
  const { data, error } = res;
  if (!error) return data?.session != null ? "signed_in" : "check_email";
  if (error.code === "user_already_exists" || error.code === "email_exists") {
    return "already_registered";
  }
  if (error.code === "weak_password") return "weak_password";
  if (error.code === "email_address_invalid") return "invalid_email";
  if (error.status === 429) return "rate_limited";
  if (error.name === "AuthRetryableFetchError" || error.status === 0) return "offline";
  return "error";
}
