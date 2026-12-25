import type { GrammarSource } from "./learning/grammarTasks.ts";
import type { SeenFamily } from "./data/learningStore.ts";
import { packsPlayable } from "./learning/taskExercises.ts";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Shell } from "./app/Shell.tsx";
import { applyCountryTheme } from "./app/theme.ts";
import { parseHash, routeToHash, type Route } from "./app/router.ts";
import { signOut, type AuthPort } from "./auth/auth.ts";
import type { SignUpPort } from "./auth/signUp.ts";
import { openCountries, ROUTE, type CountryId } from "./content/route.ts";
import { loadSamplePack, type SamplePack } from "./content/samplePack.ts";
import type { UnlockEntry } from "./core/gate.ts";
import { createMemoryStore, type MemoryStore } from "./data/memoryStore.ts";
import {
  StoreError,
  type LearningStore,
  type Settings,
} from "./data/learningStore.ts";
import { localDay } from "./core/time.ts";
import type { DraftStore } from "./drafts/draftStore.ts";
import { openLocalDrafts, type LocalDrafts } from "./drafts/localDrafts.ts";
import { createMemoryDraftStore } from "./drafts/memoryDraftStore.ts";
import type { SimBank } from "./sim/bank.ts";
import { createMemorySimStore } from "./sim/memorySimStore.ts";
import type { SimStore } from "./sim/simStore.ts";
import { t } from "./i18n/index.ts";
import { lazyScreen } from "./app/lazyScreen.tsx";
import { useCountryPacks } from "./app/useCountryPacks.ts";
import { clearAssessmentSessions } from "./learning/assessmentSession.ts";
import { startNextLearningDay } from "./learning/planToday.ts";
import { clearGameSaves } from "./games/gameSave.ts";
import { clearShown } from "./learning/shownSentences.ts";
import { Setup } from "./screens/Setup.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { SignUp } from "./screens/SignUp.tsx";
import { Today, contentItemKinds, contentLemmas, contentSenses, contentShows } from "./screens/Today.tsx";

// Screens off the first path load on first use, each as its own chunk.
const Fixes = lazyScreen(() => import("./screens/Fixes.tsx").then((m) => m.Fixes));
const Dictionary = lazyScreen(() => import("./screens/Dictionary.tsx").then((m) => m.Dictionary));
const DailyReport = lazyScreen(() => import("./screens/DailyReport.tsx").then((m) => m.DailyReport));
const DayAssessment = lazyScreen(() => import("./screens/DayAssessment.tsx").then((m) => m.DayAssessment));
const Diagnosis = lazyScreen(() => import("./screens/Diagnosis.tsx").then((m) => m.Diagnosis));
const Journal = lazyScreen(() => import("./screens/Journal.tsx").then((m) => m.Journal));
const Notebook = lazyScreen(() => import("./screens/Notebook.tsx").then((m) => m.Notebook));
const Play = lazyScreen(() => import("./screens/Play.tsx").then((m) => m.Play));
const Progress = lazyScreen(() => import("./screens/Progress.tsx").then((m) => m.Progress));
const Readiness = lazyScreen(() => import("./screens/SimBankGate.tsx").then((m) => m.ReadinessScreen));
const Simulation = lazyScreen(() => import("./screens/SimBankGate.tsx").then((m) => m.SimulationScreen));
const Writing = lazyScreen(() => import("./screens/Writing.tsx").then((m) => m.Writing));

export type AuthProps = {
  port: AuthPort;
  initialSignedIn: boolean;
  redirectTo: string;
  signUp?: SignUpPort;
};

const NAV: { name: Exclude<Route["name"], "play" | "set" | "signup" | "assessment" | "practice" | "report">; key: string }[] =
  [
    { name: "today", key: "nav.today" },
    { name: "progress", key: "nav.progress" },
    { name: "journal", key: "nav.journal" },
    { name: "dictionary", key: "nav.dictionary" },
    { name: "notebook", key: "nav.notebook" },
    { name: "fixes", key: "nav.fixes" },
    { name: "diagnosis", key: "nav.diagnosis" },
    { name: "writing", key: "nav.writing" },
    { name: "simulation", key: "nav.simulation" },
    { name: "readiness", key: "nav.readiness" },
    { name: "settings", key: "nav.settings" },
  ];

// Routes outside the nav highlight the destination they belong to.
const NAV_FOR_ROUTE: Record<string, string> = {
  play: "today",
  set: "today",
  assessment: "today",
  practice: "today",
  report: "today",
};

// Writing is shown since the drafts client passed the cross-provider review (S07E,
// 2026-12-14); VITE_SHOW_WRITING=false hides it again.
const SHOW_WRITING = import.meta.env.VITE_SHOW_WRITING !== "false";
const VISIBLE_NAV = NAV.filter((n) => n.name !== "writing" || SHOW_WRITING);

// Routes whose screens show country content; the others do not wait for the packs.
const NEEDS_PACKS = new Set<Route["name"]>([
  "today",
  "journal",
  "progress",
  "dictionary",
  "notebook",
  "diagnosis",
  "play",
  "set",
  "assessment",
  "practice",
  "report",
]);
// Screens that plan from the open countries or read them from the store themselves (Today
// plans the day, the Journal lists the countries, the report starts the next day). Once a
// screen has been shown, these also wait whenever a newly opened country's pack is still
// loading; the other screens keep the countries they show until it arrives, then update in
// place, as they did when an unlock landed.
const WAITS_FOR_NEW_COUNTRY = new Set<Route["name"]>(["today", "journal", "report"]);

function navHash(name: (typeof NAV)[number]["name"]): string {
  if (name === "today") return "#today";
  if (name === "fixes") return "#fixes";
  return routeToHash({ name, query: "" } as Route);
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

// With no open pack (a later, still locked country loaded but the open ones did not) the
// result is an empty pack for the first open country: the sample is only for when no
// country pack loads at all.
export function combinePacks(openPacks: SamplePack[], emptyCountryId: string): SamplePack {
  if (openPacks.length === 1) return openPacks[0]!;
  const last = openPacks[openPacks.length - 1];
  return {
    packId: openPacks.map((p) => p.packId).join("+"),
    countryId: last?.countryId ?? emptyCountryId,
    senses: openPacks.flatMap((p) => p.senses),
    rules: openPacks.flatMap((p) => p.rules),
    stations: openPacks.flatMap((p) => p.stations),
    exercises: openPacks.flatMap((p) => p.exercises),
    explanations: Object.assign(
      {},
      ...openPacks.map((p) => p.explanations),
    ) as Record<string, string[]>,
    grammarRules: openPacks.flatMap((p) => p.grammarRules ?? []),
    grammarExercises: openPacks.flatMap((p) => p.grammarExercises ?? []),
  };
}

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
  simBank: SimBank | null | undefined;
  getLocal(): Promise<LocalDrafts | null>;
  demo: boolean;
  auth?: AuthProps;
  onSignedOut(): void;
  fatigue: string | null;
  onFatigue(id: string): void;
}) {
  const [unlocks, setUnlocks] = useState<UnlockEntry[]>([]);
  // The open countries are known once the first unlock read has landed (or failed, which
  // leaves the first country open, as before).
  const [unlocksRead, setUnlocksRead] = useState(false);
  // Only the latest unlock read may land, so a slow read started before an unlock was
  // recorded cannot replace the newer list.
  const unlockRead = useRef(0);
  const mounted = useRef(true);
  const refreshUnlocks = useCallback(() => {
    const read = ++unlockRead.current;
    store.listUnlocks().then(
      (list) => {
        if (mounted.current && read === unlockRead.current) {
          setUnlocks(list);
          setUnlocksRead(true);
        }
      },
      () => {
        if (mounted.current && read === unlockRead.current) setUnlocksRead(true);
      },
    );
  }, [store]);
  useEffect(() => {
    mounted.current = true;
    refreshUnlocks();
    return () => {
      mounted.current = false;
      unlockRead.current++;
    };
  }, [refreshUnlocks]);
  // Play records unlocks; the shell rereads them once the write completes, even if the
  // learner has already left Play.
  const playStore = useMemo<LearningStore>(
    () => ({
      ...store,
      recordUnlock: async (countryId: string) => {
        const entry = await store.recordUnlock(countryId);
        if (mounted.current) {
          setUnlocks((prev) =>
            prev.some((u) => u.countryId === entry.countryId)
              ? prev
              : [...prev, entry],
          );
          refreshUnlocks();
        }
        return entry;
      },
    }),
    [store, refreshUnlocks],
  );

  const rawRoute = useRoute();
  const route: Route =
    rawRoute.name === "writing" && !SHOW_WRITING ? { name: "today" } : rawRoute;

  const unlockedOpen = useMemo(() => openCountries(unlocks), [unlocks]);
  // Country content loads per country, as its own chunk, for the open countries.
  const countryPacks = useCountryPacks(unlockedOpen, true);
  // Every screen with country content waits until the open countries are known and each one
  // has its pack.
  const packsReady = unlocksRead && countryPacks.status === "ready" && countryPacks.current;
  // The open countries the screens use: the latest set whose packs have all loaded, so no
  // screen is ever given an open country without its content.
  const shownOpen = useRef<CountryId[] | null>(null);
  if (packsReady) shownOpen.current = unlockedOpen;
  const open = shownOpen.current ?? unlockedOpen;
  // The current country is the last open one, the same the Journal shows as active.
  const currentCountry = open[open.length - 1] ?? ROUTE[0];
  useEffect(() => {
    applyCountryTheme(currentCountry);
    return () => {
      applyCountryTheme(undefined);
    };
  }, [currentCountry]);
  const loadedPacks = useMemo(
    () => (countryPacks.status === "loading" ? {} : countryPacks.loadedPacks),
    [countryPacks],
  );
  const waitForPacks =
    NEEDS_PACKS.has(route.name) &&
    !packsReady &&
    (shownOpen.current === null || WAITS_FOR_NEW_COUNTRY.has(route.name));
  const hasLoadedCountry = useMemo(
    () => ROUTE.some((id) => loadedPacks[id] !== undefined),
    [loadedPacks],
  );
  const pack = useMemo(() => {
    if (!hasLoadedCountry) return loadSamplePack();
    const openPacks = open
      .map((id) => loadedPacks[id])
      .filter((p): p is SamplePack => p !== undefined);
    return combinePacks(openPacks, open[0] ?? ROUTE[0]);
  }, [hasLoadedCountry, loadedPacks, open]);
  const packs = useMemo<Record<string, SamplePack>>(() => {
    if (!hasLoadedCountry) {
      const sample = loadSamplePack();
      return { [sample.countryId]: sample };
    }
    const result: Record<string, SamplePack> = {};
    for (const id of ROUTE) {
      const p = loadedPacks[id];
      if (p) result[id] = p;
    }
    return result;
  }, [hasLoadedCountry, loadedPacks]);
  // Tasks planned on the sample pack stay playable after reviewed country content replaces it.
  const fallbackPacks = useMemo(() => {
    const sample = loadSamplePack();
    return sample.packId === pack.packId ? [] : [sample];
  }, [pack]);
  const senseIds = useMemo(() => pack.senses.map((s) => s.id), [pack]);
  // Grammar for planning (DEC-36): new lessons from the current country, checks and
  // re-lessons over every open country. The sample pack has none.
  const grammar = useMemo<GrammarSource | undefined>(() => {
    if (!hasLoadedCountry) return undefined;
    return {
      current: loadedPacks[currentCountry]?.grammarRules ?? [],
      rules: pack.grammarRules ?? [],
      exercises: pack.grammarExercises ?? [],
    };
  }, [hasLoadedCountry, loadedPacks, currentCountry, pack]);
  // Same rule as Play: a task is playable when some shown pack still has exercises for it.
  const playable = useCallback(
    (taskId: string, seen: SeenFamily[]) => packsPlayable([pack, ...fallbackPacks], taskId, seen),
    [pack, fallbackPacks],
  );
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

  // The fix-page badge: read on load, on route change, after a thread is opened, and at most
  // once a minute while the app is open.
  const [fixUnread, setFixUnread] = useState(0);
  const refreshFixUnread = useCallback(() => {
    store.fixUnreadCount().then(
      (n) => {
        if (mounted.current) setFixUnread(n);
      },
      () => {},
    );
  }, [store]);
  useEffect(() => {
    refreshFixUnread();
  }, [refreshFixUnread, route.name]);
  useEffect(() => {
    const id = window.setInterval(refreshFixUnread, 60_000);
    return () => window.clearInterval(id);
  }, [refreshFixUnread]);

  // Local end-to-end checks only (`vite build --mode e2e`, demo mode): lets a browser test
  // play the team side. Absent from production builds; `check:dist` enforces it.
  useEffect(() => {
    if (import.meta.env.MODE !== "e2e" || !demo || !("teamPostFixMessage" in store)) return;
    const memory = store as unknown as Pick<MemoryStore, "teamPostFixMessage">;
    const w = window as unknown as { __amirnetE2E?: unknown };
    w.__amirnetE2E = {
      teamPostFixMessage: async (m: Parameters<MemoryStore["teamPostFixMessage"]>[0]) => {
        const id = await memory.teamPostFixMessage(m);
        refreshFixUnread();
        return id;
      },
    };
    return () => {
      delete w.__amirnetE2E;
    };
  }, [demo, store, refreshFixUnread]);

  const goToday = useCallback(() => {
    window.location.hash = "#today";
  }, []);

  const goAssessment = useCallback(() => {
    window.location.hash = routeToHash({ name: "assessment" });
  }, []);

  const goReport = useCallback(() => {
    window.location.hash = routeToHash({ name: "report", seq: null });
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
  } else if (waitForPacks) {
    // No screen shows content before its packs have loaded.
    body =
      countryPacks.status === "error" ? (
        <div role="alert">
          <p>{t("app.error")}</p>
          <button type="button" onClick={countryPacks.retry}>
            {t("app.retry")}
          </button>
        </div>
      ) : (
        <p role="status">{t("app.loading")}</p>
      );
  } else {
    switch (route.name) {
      case "journal":
        // Journal reads unlocks once per mount; remount it when the open countries change
        // (an unlock write can finish after the learner has left Play).
        body = <Journal key={open.join("+")} store={store} packs={packs} />;
        break;
      case "progress":
        body = <Progress store={store} pack={pack} fallbackPacks={fallbackPacks} />;
        break;
      case "dictionary":
        body = (
          <Dictionary pack={pack} store={store} initialQuery={route.query} />
        );
        break;
      case "fixes":
        body = <Fixes store={store} onChanged={refreshFixUnread} view={route.view} />;
        break;
      case "notebook":
        body = <Notebook pack={pack} store={store} />;
        break;
      case "diagnosis":
        // Diagnosis picks its items on mount, so it restarts when the open countries change.
        body = (
          <Diagnosis
            key={pack.packId}
            store={store}
            pack={pack}
            scope={demo ? "demo" : "account"}
            onDone={goToday}
          />
        );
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
            store={playStore}
            pack={pack}
            fallbackPacks={fallbackPacks}
            taskId={route.taskId}
            onDone={goToday}
            onAssessment={goAssessment}
          />
        );
        break;
      case "set":
        body = (
          <Play
            key="set"
            store={playStore}
            pack={pack}
            fallbackPacks={fallbackPacks}
            taskId="set"
            onDone={goToday}
            onAssessment={goAssessment}
          />
        );
        break;
      case "assessment":
        body = (
          <DayAssessment
            store={playStore}
            pack={pack}
            fallbackPacks={fallbackPacks}
            scope={demo ? "demo" : "account"}
            onDone={goToday}
            onReport={goReport}
          />
        );
        break;
      case "practice":
        body = (
          <DayAssessment
            key="practice"
            mode="practice"
            store={playStore}
            pack={pack}
            fallbackPacks={fallbackPacks}
            scope={demo ? "demo" : "account"}
            onDone={goReport}
          />
        );
        break;
      case "report":
        body = (
          <DailyReport
            key={route.seq ?? "current"}
            store={store}
            pack={pack}
            fallbackPacks={fallbackPacks}
            seq={route.seq}
            onPractice={() => {
              window.location.hash = routeToHash({ name: "practice" });
            }}
            onNextDay={async () => {
              await startNextLearningDay(store, senseIds, playable, contentShows(), contentLemmas(), contentSenses(), contentItemKinds(), grammar);
              goToday();
            }}
            onDone={goToday}
          />
        );
        break;
      default:
        body = (
          <Today
            store={store}
            countryId={currentCountry}
            senseIds={senseIds}
            playable={playable}
            grammar={grammar}
            fatigue={fatigue}
            onFatigue={onFatigue}
          />
        );
    }
  }

  return (
    <Shell
      items={VISIBLE_NAV.map((n) => ({ name: n.name, key: n.key, href: navHash(n.name), ...(n.name === "fixes" ? { badge: fixUnread } : {}) }))}
      current={NAV_FOR_ROUTE[route.name] ?? route.name}
      countryId={currentCountry}
      onSignOut={
        auth
          ? () => {
              void signOut(auth.port).then(onSignedOut);
            }
          : undefined
      }
    >
      {demo && <p role="note">{t("app.demo")}</p>}
      <Suspense fallback={<p role="status">{t("app.loading")}</p>}>{body}</Suspense>
    </Shell>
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
  /** Omitted: the shipped bank loads when Simulation or Readiness opens. null: no bank. */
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
      simBank={simBank}
      getLocal={getLocal}
      demo={!store}
      auth={auth}
      fatigue={fatigue}
      onFatigue={setFatigue}
      onSignedOut={() => {
        clearAssessmentSessions();
        clearGameSaves();
        clearShown();
        setFatigue(null);
        setSignedIn(false);
      }}
    />
  );
}

export default App;
