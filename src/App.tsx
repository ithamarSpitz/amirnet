import { useCallback, useEffect, useMemo, useState } from "react";
import { parseHash, routeToHash, type Route } from "./app/router.ts";
import { signOut, type AuthPort } from "./auth/auth.ts";
import type { SignUpPort } from "./auth/signUp.ts";
import { loadCountryPack } from "./content/countryPack.ts";
import { loadSamplePack } from "./content/samplePack.ts";
import { createMemoryStore } from "./data/memoryStore.ts";
import { StoreError, type LearningStore, type Settings } from "./data/learningStore.ts";
import { t } from "./i18n/index.ts";
import { Dictionary } from "./screens/Dictionary.tsx";
import { Diagnosis } from "./screens/Diagnosis.tsx";
import { Journal } from "./screens/Journal.tsx";
import { Notebook } from "./screens/Notebook.tsx";
import { Play } from "./screens/Play.tsx";
import { Setup } from "./screens/Setup.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { SignUp } from "./screens/SignUp.tsx";
import { Today } from "./screens/Today.tsx";

export type AuthProps = {
  port: AuthPort;
  initialSignedIn: boolean;
  redirectTo: string;
  signUp?: SignUpPort;
};

const NAV: { name: Exclude<Route["name"], "play" | "signup">; key: string }[] = [
  { name: "today", key: "nav.today" },
  { name: "journal", key: "nav.journal" },
  { name: "dictionary", key: "nav.dictionary" },
  { name: "notebook", key: "nav.notebook" },
  { name: "diagnosis", key: "nav.diagnosis" },
  { name: "settings", key: "nav.settings" },
];

function navHash(name: (typeof NAV)[number]["name"]): string {
  return name === "today" ? "#today" : routeToHash({ name, query: "" } as Route);
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

type SettingsState =
  | { status: "loading" }
  | { status: "error"; offline: boolean }
  | { status: "ready"; settings: Settings | null };

function SignedIn({
  store,
  demo,
  auth,
  onSignedOut,
  fatigue,
  onFatigue,
}: {
  store: LearningStore;
  demo: boolean;
  auth?: AuthProps;
  onSignedOut(): void;
  fatigue: string | null;
  onFatigue(id: string): void;
}) {
  const pack = useMemo(
    () =>
      loadCountryPack("switzerland", {
        includePending: import.meta.env.VITE_SHOW_PENDING_CONTENT === "true",
      }) ?? loadSamplePack(),
    [],
  );
  const packs = useMemo(() => ({ [pack.countryId]: pack }), [pack]);
  const senseIds = useMemo(() => pack.senses.map((s) => s.id), [pack]);
  const route = useRoute();
  const [state, setState] = useState<SettingsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    store.getSettings().then(
      (settings) => {
        if (!cancelled) setState({ status: "ready", settings });
      },
      (e: unknown) => {
        if (!cancelled) {
          setState({ status: "error", offline: e instanceof StoreError && e.code === "offline" });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store, attempt]);

  const goToday = useCallback(() => {
    window.location.hash = "#today";
  }, []);

  let body;
  if (state.status === "loading") {
    body = <p role="status">{t("app.loading")}</p>;
  } else if (state.status === "error") {
    body = (
      <div role="alert">
        <p>{state.offline ? t("app.offline") : t("app.error")}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          {t("app.retry")}
        </button>
      </div>
    );
  } else if (state.settings === null || route.name === "settings") {
    body = (
      <Setup
        store={store}
        initial={state.settings ?? undefined}
        onDone={() => {
          setAttempt((n) => n + 1);
          if (route.name === "settings") goToday();
        }}
      />
    );
  } else {
    switch (route.name) {
      case "journal":
        body = <Journal store={store} packs={packs} />;
        break;
      case "dictionary":
        body = <Dictionary pack={pack} store={store} initialQuery={route.query} />;
        break;
      case "notebook":
        body = <Notebook pack={pack} store={store} />;
        break;
      case "diagnosis":
        body = <Diagnosis store={store} pack={pack} onDone={goToday} />;
        break;
      case "play":
        body = (
          <Play key={route.taskId} store={store} pack={pack} taskId={route.taskId} onDone={goToday} />
        );
        break;
      default:
        body = (
          <Today
            store={store}
            senseIds={senseIds}
            fatigue={fatigue}
            onFatigue={onFatigue}
          />
        );
    }
  }

  return (
    <main dir="rtl" lang="he">
      <header>
        <h1>{t("app.title")}</h1>
        <nav aria-label={t("app.nav")}>
          {NAV.map((n) => (
            <a key={n.name} href={navHash(n.name)}>
              {t(n.key)}
            </a>
          ))}
        </nav>
        {auth && (
          <button
            type="button"
            onClick={() => {
              void signOut(auth.port).then(onSignedOut);
            }}
          >
            {t("auth.signOut")}
          </button>
        )}
      </header>
      {demo && <p role="note">{t("app.demo")}</p>}
      {body}
    </main>
  );
}

export function App({ auth, store }: { auth?: AuthProps; store?: LearningStore } = {}) {
  const [signedIn, setSignedIn] = useState(auth?.initialSignedIn ?? true);
  const [fatigue, setFatigue] = useState<string | null>(null);
  const route = useRoute();
  const demoStore = useMemo(
    () => (store ? null : createMemoryStore({ now: () => new Date() })),
    [store],
  );

  if (auth && !signedIn) {
    const showSignUp = route.name === "signup" && auth.signUp !== undefined;
    return (
      <main dir="rtl" lang="he">
        {showSignUp && auth.signUp ? (
          <SignUp
            port={auth.signUp}
            onSignedIn={() => setSignedIn(true)}
            onBack={() => {
              window.location.hash = "#";
            }}
          />
        ) : (
          <>
            <SignIn
              port={auth.port}
              redirectTo={auth.redirectTo}
              onSignedIn={() => setSignedIn(true)}
            />
            {auth.signUp !== undefined && <a href="#signup">{t("nav.signUp")}</a>}
          </>
        )}
      </main>
    );
  }

  const active = store ?? demoStore;
  if (!active) return null;
  return (
    <SignedIn
      store={active}
      demo={!store}
      auth={auth}
      fatigue={fatigue}
      onFatigue={setFatigue}
      onSignedOut={() => {
        setFatigue(null);
        setSignedIn(false);
      }}
    />
  );
}

export default App;
