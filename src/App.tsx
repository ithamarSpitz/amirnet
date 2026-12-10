import { useState } from "react";
import { signOut, type AuthPort } from "./auth/auth.ts";
import { t } from "./i18n/index.ts";
import { SignIn } from "./screens/SignIn.tsx";

export type AuthProps = {
  port: AuthPort;
  initialSignedIn: boolean;
  redirectTo: string;
};

export function App({ auth }: { auth?: AuthProps } = {}) {
  const [signedIn, setSignedIn] = useState(auth?.initialSignedIn ?? true);

  if (auth && !signedIn) {
    return (
      <main dir="rtl" lang="he">
        <SignIn
          port={auth.port}
          redirectTo={auth.redirectTo}
          onSignedIn={() => setSignedIn(true)}
        />
      </main>
    );
  }

  return (
    <main dir="rtl" lang="he">
      <h1>{t("app.title")}</h1>
      <p>{t("app.tagline")}</p>
      <nav>
        <a href="#today">{t("nav.today")}</a>
        <a href="#journal">{t("nav.journal")}</a>
      </nav>
      <p lang="en" dir="ltr">
        The journal is waiting for you.
      </p>
      {auth && (
        <button
          type="button"
          onClick={() => {
            void signOut(auth.port).then(() => setSignedIn(false));
          }}
        >
          {t("auth.signOut")}
        </button>
      )}
    </main>
  );
}

export default App;
