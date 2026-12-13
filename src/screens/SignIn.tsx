import { useState, type FormEvent } from "react";
import { signIn, type AuthPort } from "../auth/auth.ts";
import { t } from "../i18n/index.ts";

type Props = {
  port: AuthPort;
  /** Kept for callers; password reset emails are no longer sent from the app. */
  redirectTo?: string;
  onSignedIn(): void;
};

export function SignIn({ port, onSignedIn }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Supabase sends reset emails only to team addresses, so the site owner resets passwords.
  const [showForgot, setShowForgot] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage(null);
    try {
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
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <h1>{t("auth.title")}</h1>
      <label htmlFor="auth-email">{t("auth.email")}</label>
      <input
        id="auth-email"
        type="email"
        autoComplete="username"
        dir="ltr"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label htmlFor="auth-password">{t("auth.password")}</label>
      <input
        id="auth-password"
        type="password"
        autoComplete="current-password"
        dir="ltr"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={pending}>
        {t("auth.signIn")}
      </button>
      {message && <p role="alert">{message}</p>}
      <button
        type="button"
        disabled={pending}
        aria-expanded={showForgot}
        onClick={() => setShowForgot((v) => !v)}
      >
        {t("auth.forgot")}
      </button>
      {showForgot && <p role="note">{t("auth.forgot.note")}</p>}
    </form>
  );
}
