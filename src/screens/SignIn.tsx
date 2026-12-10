import { useState, type FormEvent } from "react";
import { requestReset, signIn, type AuthPort } from "../auth/auth.ts";
import { t } from "../i18n/index.ts";

type Props = {
  port: AuthPort;
  redirectTo: string;
  onSignedIn(): void;
};

export function SignIn({ port, redirectTo, onSignedIn }: Props) {
  const [mode, setMode] = useState<"signIn" | "reset">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function switchMode(next: "signIn" | "reset") {
    setMode(next);
    setMessage(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage(null);
    try {
      if (mode === "signIn") {
        const r = await signIn(port, email, password);
        if (r === "ok") {
          onSignedIn();
          return;
        }
        setMessage(
          r === "invalid"
            ? t("auth.error.invalid")
            : r === "offline"
              ? t("auth.error.offline")
              : t("auth.error.generic"),
        );
      } else {
        const r = await requestReset(port, email, redirectTo);
        setMessage(
          r === "sent"
            ? t("auth.reset.sent")
            : r === "offline"
              ? t("auth.error.offline")
              : t("auth.error.generic"),
        );
      }
    } finally {
      setPending(false);
    }
  }

  const isSignIn = mode === "signIn";
  return (
    <form onSubmit={onSubmit}>
      <h1>{t(isSignIn ? "auth.title" : "auth.reset.title")}</h1>
      <label htmlFor="auth-email">{t("auth.email")}</label>
      <input
        id="auth-email"
        type="email"
        autoComplete="username"
        dir="ltr"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {isSignIn && (
        <>
          <label htmlFor="auth-password">{t("auth.password")}</label>
          <input
            id="auth-password"
            type="password"
            autoComplete="current-password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </>
      )}
      <button type="submit" disabled={pending}>
        {t(isSignIn ? "auth.signIn" : "auth.reset.button")}
      </button>
      {message && <p role="alert">{message}</p>}
      <button type="button" disabled={pending} onClick={() => switchMode(isSignIn ? "reset" : "signIn")}>
        {t(isSignIn ? "auth.forgot" : "auth.reset.back")}
      </button>
    </form>
  );
}

export default SignIn;
