import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH, signUp, type SignUpPort, type SignUpResult } from "../auth/signUp.ts";
import { t } from "../i18n/index.ts";

type Props = {
  port: SignUpPort;
  onSignedIn(): void;
  onBack(): void;
};

const MESSAGES: Record<Exclude<SignUpResult, "signed_in">, string> = {
  check_email: "signup.checkEmail",
  already_registered: "signup.error.already",
  invalid_email: "signup.error.invalidEmail",
  weak_password: "signup.error.weak",
  rate_limited: "signup.error.rateLimited",
  offline: "signup.error.offline",
  error: "signup.error.generic",
};

export function SignUp({ port, onSignedIn, onBack }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Exclude<SignUpResult, "signed_in"> | null>(null);

  const canSubmit = password === repeat && password.length >= MIN_PASSWORD_LENGTH && !pending;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setResult(null);
    try {
      const r = await signUp(port, email, password);
      if (r === "signed_in") {
        onSignedIn();
        return;
      }
      setResult(r);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <h1>{t("signup.title")}</h1>
      <label htmlFor="signup-email">{t("signup.email")}</label>
      <input
        id="signup-email"
        type="email"
        autoComplete="username"
        dir="ltr"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label htmlFor="signup-password">{t("signup.password")}</label>
      <input
        id="signup-password"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <label htmlFor="signup-repeat">{t("signup.repeat")}</label>
      <input
        id="signup-repeat"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
      />
      <button type="submit" disabled={!canSubmit}>
        {t("signup.submit")}
      </button>
      {result && <p role="alert">{t(MESSAGES[result])}</p>}
      {result === "already_registered" && (
        <button type="button" onClick={onBack}>
          {t("signup.signIn")}
        </button>
      )}
      <button type="button" onClick={onBack}>
        {t("signup.back")}
      </button>
    </form>
  );
}

export default SignUp;
