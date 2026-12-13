import type { EvidenceEvent } from "./core/mastery.ts";
import { exercisesForTask } from "./learning/taskExercises.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseHash, routeToHash, type Route } from "./app/router.ts";
import { signOut, type AuthPort } from "./auth/auth.ts";
import type { SignUpPort } from "./auth/signUp.ts";
import { loadCountryPack } from "./content/countryPack.ts";
import { loadSamplePack } from "./content/samplePack.ts";
import { createMemoryStore } from "./data/memoryStore.ts";
import {
  StoreError,
  type LearningStore,
  type Settings,
} from "./data/learningStore.ts";
import { localDay } from "./core/time.ts";
import type { DraftStore } from "./drafts/draftStore.ts";
import { openLocalDrafts, type LocalDrafts } from "./drafts/localDrafts.ts";
import { createMemoryDraftStore } from "./drafts/memoryDraftStore.ts";
import { loadSimBank, type SimBank } from "./sim/bank.ts";
import { createMemorySimStore } from "./sim/memorySimStore.ts";
import type { SimStore } from "./sim/simStore.ts";
import { t } from "./i18n/index.ts";
import { Dictionary } from "./screens/Dictionary.tsx";
import { Diagnosis } from "./screens/Diagnosis.tsx";
import { Journal } from "./screens/Journal.tsx";
import { Notebook } from "./screens/Notebook.tsx";
import { Play } from "./screens/Play.tsx";
import { Readiness } from "./screens/Readiness.tsx";
import { Simulation } from "./screens/Simulation.tsx";
import { Setup } from "./screens/Setup.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { SignUp } from "./screens/SignUp.tsx";
import { Today } from "./screens/Today.tsx";
import { Writing } from "./screens/Writing.tsx";

export type AuthProps = {
  port: AuthPort;
  initialSignedIn: boolean;
  redirectTo: string;
  signUp?: SignUpPort;
};

const NAV: { name: Exclude<Route["name"], "play" | "signup">; key: string }[] =
  [
    { name: "today", key: "nav.today" },
    { name: "journal", key: "nav.journal" },
    { name: "dictionary", key: "nav.dictionary" },
    { name: "notebook", key: "nav.notebook" },
    { name: "diagnosis", key: "nav.diagnosis" },
    { name: "writing", key: "nav.writing" },
    { name: "simulation", key: "nav.simulation" },
    { name: "readiness", key: "nav.readiness" },
    { name: "settings", key: "nav.settings" },
  ];

// Writing stays hidden until the drafts client passes the cross-provider review
// (operator, 2026-12-13); VITE_SHOW_WRITING=true shows it.
const SHOW_WRITING = import.meta.env.VITE_SHOW_WRITING === "true";
const VISIBLE_NAV = NAV.filter((n) => n.name !== "writing" || SHOW_WRITING);

function navHash(name: (typeof NAV)[number]["name"]): string {
  return name === "today"
    ? "#today"
    : routeToHash({ name, query: "" } as Route);
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() =>
    parseHash(window.location.hash),
  );
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

type WritingGate =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; slot: string; local: LocalDrafts | null };

/** An earlier writing draft that exists only on this device reopens first, so it can sync. */
async function writingSlot(
  drafts: DraftStore,
  local: LocalDrafts | null,
  day: string,
) {
  const today = `writing|${day}`;
  if (!local) return today;
  try {
    const unsynced = new Set(
      (await local.list())
        .filter((r) => r.sync === "local")
        .map((r) => r.draftId),
    );
    if (unsynced.size === 0) return today;
    const open = (await drafts.listDrafts())
      .filter(
        (d) => d.taskSlotId.startsWith("writing|") && unsynced.has(d.draftId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return open[0]?.taskSlotId ?? today;
  } catch {
    return today;
  }
}

function WritingRoute({
  store,
  drafts,
  getLocal,
  onDone,
}: {
  store: LearningStore;
  drafts: DraftStore;
  getLocal(): Promise<LocalDrafts | null>;
  onDone(): void;
}) {
  const [gate, setGate] = useState<WritingGate>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    Promise.all([store.serverNow(), getLocal()])
      .then(async ([now, local]) => ({
        slot: await writingSlot(drafts, local, localDay(now)),
        local,
      }))
      .then(
        ({ slot, local }) => {
          if (!cancelled) setGate({ status: "ready", slot, local });
        },
        () => {
          if (!cancelled) setGate({ status: "error" });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [store, drafts, getLocal]);
  if (gate.status === "loading") return <p role="status">{t("app.loading")}</p>;
  if (gate.status === "error") {
    return (
      <div role="alert">
        <p>{t("app.error")}</p>
      </div>
    );
  }
  return (
    <Writing
      store={drafts}
      local={gate.local}
      taskSlotId={gate.slot}
      onDone={onDone}
    />
  );
}

type SettingsState =
  | { status: "loading" }
  | { status: "error"; offline: boolean }
  | { status: "ready"; settings: Settings | null };

function SignedIn({
  store,
  drafts,
  sims,
  simBank,
  getLocal,
  demo,
  auth,
  onSignedOut,
  fatigue,
  onFatigue,
}: {
  store: LearningStore;
  drafts: DraftStore;
  sims: SimStore;
  simBank: SimBank | null;
  getLocal(): Promise<LocalDrafts | null>;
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
  // Tasks planned on the sample pack stay playable after reviewed country content replaces it.
  const fallbackPacks = useMemo(() => {
    const sample = loadSamplePack();
    return sample.packId === pack.packId ? [] : [sample];
  }, [pack]);
  const senseIds = useMemo(() => pack.senses.map((s) => s.id), [pack]);
  // Same rule as Play: a task is playable when some shown pack still has exercises for it.
  const playable = useCallback(
    (taskId: string, events: EvidenceEvent[]) =>
      [pack, ...fallbackPacks].some(
        (p) => exercisesForTask(taskId, p.exercises, events).length > 0,
      ),
    [pack, fallbackPacks],
  );
  const rawRoute = useRoute();
  const route: Route =
    rawRoute.name === "writing" && !SHOW_WRITING ? { name: "today" } : rawRoute;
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
          setState({
            status: "error",
            offline: e instanceof StoreError && e.code === "offline",
          });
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
        body = (
          <Dictionary pack={pack} store={store} initialQuery={route.query} />
        );
        break;
      case "notebook":
        body = <Notebook pack={pack} store={store} />;
        break;
      case "diagnosis":
        body = <Diagnosis store={store} pack={pack} onDone={goToday} />;
        break;
      case "writing":
        body = (
          <WritingRoute
            store={store}
            drafts={drafts}
            getLocal={getLocal}
            onDone={goToday}
          />
        );
        break;
      case "simulation":
        body = <Simulation store={sims} bank={simBank} onDone={goToday} />;
        break;
      case "readiness":
        body = <Readiness store={sims} bank={simBank} />;
        break;
      case "play":
        body = (
          <Play
            key={route.taskId}
            store={store}
            pack={pack}
            fallbackPacks={fallbackPacks}
            taskId={route.taskId}
            onDone={goToday}
          />
        );
        break;
      default:
        body = (
          <Today
            store={store}
            senseIds={senseIds}
            playable={playable}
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
          {VISIBLE_NAV.map((n) => (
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

export function App({
  auth,
  store,
  drafts,
  sims,
  simBank,
}: {
  auth?: AuthProps;
  store?: LearningStore;
  drafts?: DraftStore;
  sims?: SimStore;
  simBank?: SimBank | null;
} = {}) {
  const [signedIn, setSignedIn] = useState(auth?.initialSignedIn ?? true);
  const [fatigue, setFatigue] = useState<string | null>(null);
  const route = useRoute();
  const demoStore = useMemo(
    () => (store ? null : createMemoryStore({ now: () => new Date() })),
    [store],
  );

  const demoSims = useMemo(
    () => (sims ? null : createMemorySimStore({ now: () => new Date() })),
    [sims],
  );
  const loadedBank = useMemo(
    () => (simBank === undefined ? loadSimBank() : simBank),
    [simBank],
  );
  const demoDrafts = useMemo(
    () => (drafts ? null : createMemoryDraftStore()),
    [drafts],
  );
  const localRef = useRef<Promise<LocalDrafts | null> | null>(null);
  const getLocal = useCallback(() => {
    localRef.current ??= openLocalDrafts().catch(() => null);
    return localRef.current;
  }, []);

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
            {auth.signUp !== undefined && (
              <a href="#signup">{t("nav.signUp")}</a>
            )}
          </>
        )}
      </main>
    );
  }

  const active = store ?? demoStore;
  const activeDrafts = drafts ?? demoDrafts;
  const activeSims = sims ?? demoSims;
  if (!active || !activeDrafts || !activeSims) return null;
  return (
    <SignedIn
      store={active}
      drafts={activeDrafts}
      sims={activeSims}
      simBank={loadedBank}
      getLocal={getLocal}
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
