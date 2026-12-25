// @vitest-environment jsdom
// S20-T2: the scripted learner of S20-T1, driven through the real screens. `App` is rendered in
// jsdom on the memory store; the learner clicks and types only what is on the screen. One full
// learning day per country (Today -> every task -> practice sets -> grammar -> day assessment ->
// daily report), two more days in Switzerland with a repeated spelling error, and checks on the
// country transition, the theme, missing translations, console errors, dead buttons and the
// Notebook. The route is built once, in order: each country is played where the logic learner
// of T1 has brought the store to that country's first learning day.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import App from "./App.tsx";
import { loadCountryPack } from "./content/countryPackSync.ts";
import { ROUTE, type CountryId } from "./content/route.ts";
import type { SamplePack } from "./content/samplePack.ts";
import type { LearningStore, StoredPlan } from "./data/learningStore.ts";
import { t } from "./i18n/index.ts";
import { splitLatinRuns } from "./i18n/MixedText.tsx";
import { currentCountry, misspell, nextStudyDay, runLearningDay, startOfCountry, type Learner } from "./journey/learner.ts";
import { blankSentence } from "./learning/generatedItems.ts";
import { parseGrammarTask } from "./learning/grammarTasks.ts";
import { PRACTICE_SET_SIZE } from "./learning/practiceSet.ts";
import { parseSpellingTask } from "./learning/spellingPractice.ts";

const TOTAL_TIMEOUT_MS = 1_800_000;

// ---- what the learner knows: the answers of the content packs ----------------------

type Sense = SamplePack["senses"][number];
const packs: SamplePack[] = ROUTE.flatMap((id) => {
  const p = loadCountryPack(id, { includePending: false });
  return p ? [p] : [];
});
const senses: Sense[] = packs.flatMap((p) => p.senses);
const lemmaGlosses = new Map<string, Set<string>>();
for (const s of senses) (lemmaGlosses.get(s.lemma.toLowerCase()) ?? lemmaGlosses.set(s.lemma.toLowerCase(), new Set()).get(s.lemma.toLowerCase())!).add(s.gloss);
const posOfLemma = new Map(senses.map((s) => [s.lemma.toLowerCase(), s.pos]));
const typedAnswers = new Map<string, string[]>();
const choiceAnswers = new Map<string, string>();
for (const e of packs.flatMap((p) => p.exercises)) {
  const cue = (e as { cue?: string }).cue ?? "";
  if (e.kind === "typed") typedAnswers.set(`${cue}|${norm(e.prompt)}`, e.acceptedAnswers);
  if (e.kind === "choice") choiceAnswers.set(`${e.prompt}|${[...e.options].sort().join("|")}`, e.options[e.correctIndex] as string);
}
const clozeAnswers = new Map<string, string>();
const sentences: string[] = [];
for (const s of senses) {
  const blank = blankSentence(s.example, s.lemma);
  if (blank !== null) clozeAnswers.set(blank, s.lemma);
  sentences.push(s.example);
}
for (const g of packs.flatMap((p) => p.grammarRules ?? [])) sentences.push(...g.examples);

function norm(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

// ---- the screen -----------------------------------------------------------------------

type Env = {
  learner: Learner;
  counter: { writes: number };
  store: LearningStore;
  /** Typed recalls misspelt on purpose (a dropped doubled letter) left today. */
  forced: { left: number; words: string[] };
  stats: Stats;
};

type Stats = {
  progress: string[];
  clicks: number;
  grammarLessons: number;
  assessments: number;
  reports: number;
  spellingRules: number;
  spellingTitles: string[];
  gameItems: number;
  sets: number;
};

const newStats = (): Stats => ({ progress: [], clicks: 0, grammarLessons: 0, assessments: 0, reports: 0, spellingRules: 0, spellingTitles: [], gameItems: 0, sets: 0 });

let errorSpy: MockInstance<(...args: unknown[]) => void>;
let missingSeen: string[] = [];
let observer: MutationObserver | null = null;

function recordMissing(): void {
  const text = document.body.textContent ?? "";
  if (text.includes("[[")) missingSeen.push(text.slice(text.indexOf("[["), text.indexOf("[[") + 60));
}

function unexpectedErrors(): unknown[][] {
  return errorSpy.mock.calls.filter((args) => !args.some((a) => typeof a === "string" && a.includes("not wrapped in act")));
}

function expectClean(where: string): void {
  recordMissing();
  expect(missingSeen, `${where}: missing translation marker`).toEqual([]);
  expect(unexpectedErrors(), `${where}: console.error`).toEqual([]);
}

function countWrites(store: LearningStore): { store: LearningStore; counter: { writes: number } } {
  const counter = { writes: 0 };
  const wrapped = { ...store } as Record<string, unknown>;
  for (const [key, value] of Object.entries(store)) {
    if (typeof value !== "function" || /^(get|list|serverNow)/.test(key)) continue;
    wrapped[key] = async (...args: unknown[]) => {
      const result = await (value as (...a: unknown[]) => Promise<unknown>).apply(store, args);
      counter.writes += 1;
      return result;
    };
  }
  return { store: wrapped as unknown as LearningStore, counter };
}

async function setHash(h: string): Promise<void> {
  await act(async () => {
    window.location.hash = h;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

const stamp = (env: Env) => `${window.location.hash}\u0000${env.counter.writes}\u0000${document.body.innerHTML}`;

/** Click an enabled element and require that the DOM, the route or the store changed. */
async function click(env: Env, el: HTMLElement, what: string): Promise<void> {
  if ((el as HTMLButtonElement).disabled) throw new Error(`the script clicked a disabled control: ${what}`);
  const before = stamp(env);
  env.stats.clicks += 1;
  fireEvent.click(el);
  env.learner.clock.tick(700);
  const link = el.closest("a");
  if (link?.getAttribute("href")?.startsWith("#")) await setHash(window.location.hash);
  try {
    await waitFor(
      () => {
        if (stamp(env) === before) throw new Error("unchanged");
      },
      { timeout: 4000, interval: 5 },
    );
  } catch {
    throw new Error(`"${what}" is enabled and was clicked but changed neither the DOM, the route nor the store (${window.location.hash})`);
  }
}

const q = {
  button: (name: string | RegExp) => screen.queryByRole("button", { name }),
  buttons: (name: string | RegExp) => screen.queryAllByRole("button", { name }) as HTMLButtonElement[],
};

function enabled(list: HTMLElement[]): HTMLElement[] {
  return list.filter((b) => !(b as HTMLButtonElement).disabled);
}

function recordProgress(env: Env): void {
  const re = new RegExp(`^${t("play.set.progress").replace("{n}", "(\\d+)").replace("{m}", String(PRACTICE_SET_SIZE))}$`);
  for (const span of document.querySelectorAll(".progress-label")) {
    const text = span.textContent ?? "";
    const m = re.exec(text);
    if (m && env.stats.progress[env.stats.progress.length - 1] !== text) env.stats.progress.push(text);
  }
}

// ---- answering one exercise ---------------------------------------------------------

function typedAnswer(): string | null {
  const form = document.querySelector("section.scene form");
  const ps = [...(form?.querySelectorAll("p") ?? [])].map((p) => norm(p.textContent ?? ""));
  const prompt = ps[ps.length - 1] ?? "";
  const cue = ps.length > 1 ? (ps[0] as string) : "";
  const known = typedAnswers.get(`${cue}|${prompt}`) ?? typedAnswers.get(`|${prompt}`);
  if (known?.[0] !== undefined) return known[0];
  // Generated items: the cloze sentence, or the hints (part of speech, first letters, length).
  const sentence = /\u2066([^\u2069]*)\u2069/.exec(prompt)?.[1];
  const blank = sentence === undefined ? undefined : clozeAnswers.get(norm(sentence));
  if (blank !== undefined) return blank;
  const pos = new RegExp(`${t("games.recall.pos")}\\s*([a-z]+)`).exec(prompt)?.[1];
  const first = new RegExp(`${t("games.recall.first")}\\s*"(.)"`).exec(prompt)?.[1];
  const count = new RegExp(`${t("games.recall.count")}\\s*(\\d+)`).exec(prompt)?.[1] ?? /(\d+) letters/.exec(prompt)?.[1];
  const prefix = /starts with [\u201c"]([a-z]+)[\u201d"]/i.exec(prompt)?.[1] ?? first;
  const fit = senses.filter(
    (s) =>
      (pos === undefined || s.pos === pos) &&
      (cue === "" || s.gloss === cue || cue.includes(s.gloss)) &&
      (prefix === undefined || s.lemma.toLowerCase().startsWith(prefix.toLowerCase())) &&
      (count === undefined || s.lemma.length === Number(count)),
  );
  return fit[0]?.lemma ?? null;
}

async function answerTyped(env: Env): Promise<void> {
  const input = screen.getByLabelText(t("games.typed.label")) as HTMLInputElement;
  const right = typedAnswer() ?? "x";
  let text = right;
  // The deliberate error pattern of the spelling check: a dropped letter of a doubled pair.
  if (env.forced.left > 0 && /([a-z])\1/.test(right.toLowerCase()) && right !== "x") {
    text = misspell(right, env.learner.rng, true);
    env.forced.left -= 1;
    env.forced.words.push(right);
  }
  fireEvent.change(input, { target: { value: text } });
  await click(env, screen.getByRole("button", { name: t("games.typed.submit") }), "typed submit");
}

async function answerChoice(env: Env): Promise<void> {
  const options = enabled([...document.querySelectorAll<HTMLElement>("ul.options button")]);
  const texts = options.map((o) => o.textContent ?? "");
  const prompt = document.querySelector("p.prompt, section.scene p[lang]:last-of-type")?.textContent ?? "";
  let want = choiceAnswers.get(`${prompt}|${[...texts].sort().join("|")}`);
  if (want === undefined) {
    const cue = document.querySelector('section.scene p[lang="he"]')?.textContent ?? "";
    want = texts.find((x) => lemmaGlosses.get(x.toLowerCase())?.has(norm(cue)));
  }
  const pick = options.find((o) => o.textContent === want) ?? options[0];
  if (!pick) throw new Error("a choice exercise without an enabled option");
  await click(env, pick, "choice option");
}

async function answerMatch(env: Env): Promise<void> {
  for (let guard = 0; guard < 20; guard++) {
    const words = enabled([...within(screen.getByRole("region", { name: t("games.match.words") })).getAllByRole("button")]);
    if (words.length === 0) return;
    const word = words[0] as HTMLElement;
    const english = (word.querySelector("[lang=en]")?.textContent ?? "").toLowerCase();
    const glosses = enabled([...within(screen.getByRole("region", { name: t("games.match.glosses") })).getAllByRole("button")]);
    const wanted = lemmaGlosses.get(english);
    const gloss = glosses.find((g) => wanted?.has(norm((g.textContent ?? "").replace(new RegExp(`\\s*\\(${t("games.match.paired")}\\)$`), "")))) ?? glosses[0];
    await click(env, word, `match word ${english}`);
    if (!gloss) throw new Error("a match exercise without an enabled gloss");
    await click(env, gloss, "match gloss");
    if (!screen.queryByRole("region", { name: t("games.match.words") })) return;
  }
}

async function answerExercise(env: Env): Promise<boolean> {
  if (screen.queryByLabelText(t("games.typed.label"))) return (await answerTyped(env), true);
  if (screen.queryByRole("region", { name: t("games.match.words") })) return (await answerMatch(env), true);
  if (document.querySelector("ul.options button")) return (await answerChoice(env), true);
  return false;
}

// ---- the four games ------------------------------------------------------------------

async function playMemory(env: Env): Promise<void> {
  for (let guard = 0; guard < 80; guard++) {
    const cards = q.buttons(new RegExp(`^${t("games.memory.card")} \\d+$|^.+$`)).filter((b) => b.classList.contains("game-card"));
    const closed = enabled(cards);
    if (closed.length === 0) return;
    const first = closed[0] as HTMLElement;
    await click(env, first, "memory card");
    let matched = false;
    for (const other of enabled(cards).filter((c) => c !== first)) {
      await click(env, other, "memory card");
      if ((first as HTMLButtonElement).disabled) {
        matched = true;
        break;
      }
      await click(env, first, "memory card");
    }
    if (!matched && !(first as HTMLButtonElement).disabled) throw new Error("memory: no pair found");
    if (!screen.queryByText(t("games.memory.mismatches"), { exact: false })) return;
    if (q.button(t("games.continue"))) return;
  }
}

async function playSort(env: Env): Promise<void> {
  for (let guard = 0; guard < 30; guard++) {
    const pool = enabled([...document.querySelectorAll<HTMLElement>(".game-pool .game-word")]).filter(
      (b) => b.closest(".game-bin") === null,
    );
    if (pool.length === 0) break;
    const word = pool[0] as HTMLElement;
    const mark = (word.querySelector("mark")?.textContent ?? "").toLowerCase();
    const pos = posOfLemma.get(mark);
    const bins = [...document.querySelectorAll<HTMLElement>(".game-bin > button")];
    const bin = bins.find((b) => pos !== undefined && b.textContent === t(`games.pos.${pos}`)) ?? bins[0];
    await click(env, word, "sort word");
    await click(env, bin as HTMLElement, "sort bin");
  }
  await click(env, screen.getByRole("button", { name: t("games.check") }), "sort check");
}

async function playOrder(env: Env): Promise<void> {
  const fixed = [...document.querySelectorAll(".game-fixed")].map((s) => s.textContent ?? "");
  const pool = () => enabled([...document.querySelectorAll<HTMLElement>('.game-pool[aria-label] button, [role=group].game-pool button')]);
  const tokens = pool().map((b) => b.textContent ?? "");
  const sentence = sentences.find((s) => {
    const w = s.split(" ").filter((x) => x !== "");
    return w[0] === fixed[0] && w[w.length - 1] === fixed[1] && [...w.slice(1, -1)].sort().join(" ") === [...tokens].sort().join(" ");
  });
  const order = sentence ? sentence.split(" ").filter((x) => x !== "").slice(1, -1) : tokens;
  for (const token of order) {
    const b = pool().find((x) => x.textContent === token);
    if (!b) throw new Error(`order: no tile "${token}"`);
    await click(env, b, `order tile ${token}`);
  }
  await click(env, screen.getByRole("button", { name: t("games.check") }), "order check");
}

async function playTiles(env: Env): Promise<void> {
  const text = document.querySelector(".game-tiles p")?.textContent ?? "";
  const letters = enabled([...document.querySelectorAll<HTMLElement>("[role=group].game-pool button")]).map((b) => b.textContent ?? "");
  const cue = document.querySelector('.game-tiles span[lang="he"]')?.textContent ?? "";
  const sorted = [...letters].sort().join("");
  const lemma = senses.find((s) => s.gloss === cue && [...s.lemma].sort().join("") === sorted)?.lemma ?? letters.join("");
  expect(text).not.toBe("");
  for (const ch of lemma) {
    const b = enabled([...document.querySelectorAll<HTMLElement>("[role=group].game-pool button")]).find((x) => x.textContent === ch);
    if (!b) throw new Error(`tiles: no letter "${ch}"`);
    await click(env, b, `tile ${ch}`);
  }
  await click(env, screen.getByRole("button", { name: t("games.check") }), "tiles check");
}

async function playGameItem(env: Env): Promise<boolean> {
  if (document.querySelector(".game-memory")) return (await playMemory(env), true);
  if (document.querySelector(".game-sort")) return (await playSort(env), true);
  if (document.querySelector(".game-order")) return (await playOrder(env), true);
  if (document.querySelector(".game-tiles")) return (await playTiles(env), true);
  return false;
}

// ---- one screen at a time -----------------------------------------------------------

const CONFIDENCE = ["knew", "knew", "knew", "hesitated"] as const;
let confidenceTurn = 0;

/** Do the one next thing the learner sees. Returns false when Today or the report is shown. */
async function step(env: Env): Promise<"again" | "today" | "report"> {
  recordProgress(env);
  if (screen.queryByRole("heading", { level: 1, name: t("assessment.title") })) env.stats.assessments += 1;
  if (screen.queryByRole("heading", { level: 1, name: t("report.title") })) return "report";
  if (screen.queryByRole("heading", { level: 1, name: t("today.hero.title") })) return "today";
  const start = q.button(t("games.start"));
  if (start) {
    await click(env, start, "start exercise");
    return "again";
  }
  if (screen.queryByText(t("games.confidence.question"))) {
    const name = t(`games.confidence.${CONFIDENCE[confidenceTurn++ % CONFIDENCE.length]}`);
    await click(env, screen.getByRole("button", { name }), "confidence");
    return "again";
  }
  const cont = q.button(t("games.continue"));
  if (cont) {
    await click(env, cont, "continue");
    return "again";
  }
  const lesson = q.button(t("play.grammar.continue"));
  if (lesson) {
    env.stats.grammarLessons += 1;
    expect(document.querySelectorAll("section.scene h2 bdi[dir=ltr], section.scene p bdi[dir=ltr], section.scene li[lang=en]").length, "grammar lesson shows English runs").toBeGreaterThan(0);
    await click(env, lesson, "grammar lesson continue");
    return "again";
  }
  const rule = q.button(t("spelling.rule.continue"));
  if (rule) {
    env.stats.spellingRules += 1;
    env.stats.spellingTitles.push(document.querySelector("section.scene h2")?.textContent ?? "");
    await click(env, rule, "spelling rule continue");
    return "again";
  }
  const retry = q.button(t("games.tryAgain"));
  if (retry) {
    await click(env, retry, "game try again");
    return "again";
  }
  if (await answerExercise(env)) return "again";
  if (await playGameItem(env)) {
    env.stats.gameItems += 1;
    return "again";
  }
  const back = q.button(t("play.backToday"));
  if (back) {
    if (screen.queryByText(t("play.set.done"))) env.stats.sets += 1;
    await click(env, back, "back to Today");
    return "again";
  }
  const next = screen.queryByRole("link", { name: t("games.nextTask") });
  if (next) {
    await click(env, next, "next task");
    return "again";
  }
  // Something is loading, or the assessment hands over to the report.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });
  return "again";
}

async function untilToday(env: Env): Promise<"today" | "report"> {
  for (let i = 0; i < 4000; i++) {
    const r = await step(env);
    if (r !== "again") return r;
  }
  throw new Error(`the screens did not come back to Today (${window.location.hash}): ${document.querySelector("main")?.textContent?.slice(0, 600)}`);
}

async function waitToday(): Promise<void> {
  await screen.findByRole("heading", { level: 1, name: t("today.hero.title") }, { timeout: 5000 });
}

async function openDay(env: Env, planned: { country: CountryId; first: boolean }): Promise<StoredPlan> {
  await waitToday();
  if (screen.queryByText(t("today.fatigue.question"))) {
    await click(env, screen.getByRole("button", { name: t("today.fatigue.normal") }), "fatigue");
  }
  await screen.findByText(t("today.plan.explain"), {}, { timeout: 10_000 });
  expect(document.documentElement.dataset.country, "theme follows the country").toBe(planned.country);
  expect(document.body.textContent).toContain(`${t("today.hero.eyebrow")} · ${t(`journal.country.${planned.country}`)}`);
  const plan = await env.store.getCurrentPlan();
  expect(plan).not.toBeNull();
  return plan as StoredPlan;
}

/** From Today to the daily report: every task, then the assessment. */
async function playDay(env: Env, plan: StoredPlan): Promise<void> {
  const before = { ...env.stats };
  const todayShown = () => screen.queryByRole("heading", { level: 1, name: t("today.hero.title") }) !== null;
  const find = () =>
    screen.queryByRole("link", { name: t("today.start") }) ??
    screen.queryByRole("link", { name: t("today.assessment.start") }) ??
    screen.queryByRole("link", { name: t("today.report") });
  let reported = false;
  for (let i = 0; i < 300 && !reported; i++) {
    // Whatever screen is open is played to its end; on Today the next step is clicked.
    if ((await untilToday(env)) === "report") break;
    await waitFor(() => expect(find() !== null || !todayShown(), "Today offers a link to the next step").toBe(true), { timeout: 5000 });
    const link = find();
    if (!link || !todayShown()) continue;
    reported = link.textContent === t("today.report");
    await click(env, link, link.textContent ?? "link");
  }
  await screen.findByRole("heading", { level: 1, name: t("report.title") });
  env.stats.reports += 1;
  const done = (await env.store.getCurrentPlan()) as StoredPlan;
  expect(done.id).toBe(plan.id);
  expect(done.tasks.filter((x) => x.status !== "done").map((x) => x.taskId), "every task of the day is done").toEqual([]);
  expect(done.assessedAt, "the day is assessed").not.toBeNull();
  if (plan.tasks.some((x) => x.kind === "day_assessment")) expect(env.stats.assessments, "the day assessment was on screen").toBeGreaterThan(before.assessments);
  const wantsLesson = plan.tasks.some((x) => parseGrammarTask(x.taskId)?.kind === "lesson");
  if (wantsLesson) expect(env.stats.grammarLessons, "the planned grammar lesson was shown").toBeGreaterThan(before.grammarLessons);
  expect(screen.queryByText(t("report.error"))).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(within(document.body).getByText(`${t("report.day")} ${plan.seq}`)).toBeTruthy();
}

function checkProgressCounter(env: Env, from: number): void {
  const seen = env.stats.progress.slice(from);
  expect(seen.length, "the practice sets showed their counter").toBeGreaterThan(0);
  const max = t("play.set.progress").replace("{n}", String(PRACTICE_SET_SIZE)).replace("{m}", String(PRACTICE_SET_SIZE));
  expect(seen, `a full set reaches "${max}"`).toContain(max);
  const first = t("play.set.progress").replace("{n}", "1").replace("{m}", String(PRACTICE_SET_SIZE));
  expect(seen[0]).toBe(first);
}

async function checkNotebook(env: Env, open: CountryId[]): Promise<void> {
  await setHash("#notebook");
  await screen.findByRole("heading", { level: 1, name: t("notebook.title") });
  await screen.findByText(t("notebook.grammar.title"));
  const shown = new Set<string>();
  for (const id of open) {
    const pack = loadCountryPack(id, { includePending: false });
    for (const rule of pack?.grammarRules ?? []) {
      shown.add(rule.id);
      const li = document.querySelector(`li[data-rule="${rule.id}"]`) as HTMLElement | null;
      expect(li, `Notebook lists the shown rule ${rule.id} of ${id}`).not.toBeNull();
      const runs = (text: string): string[] => splitLatinRuns(text).filter((r) => r.latin).map((r) => r.text);
      const titles = [...(li as HTMLElement).querySelectorAll("h3 bdi[dir=ltr]")].map((b) => b.textContent);
      const bodies = [...(li as HTMLElement).querySelectorAll("p > bdi[dir=ltr]")].map((b) => b.textContent);
      expect(titles, `title English runs of ${rule.id}`).toEqual(runs(rule.title));
      expect(bodies, `body English runs of ${rule.id}`).toEqual(runs(rule.body));
      const order = (li as HTMLElement).textContent ?? "";
      let at = -1;
      for (const run of [...runs(rule.title), ...runs(rule.body)]) {
        const found = order.indexOf(run, at + 1);
        expect(found, `${rule.id}: English run "${run}" in order`).toBeGreaterThan(at);
        at = found;
      }
    }
  }
  for (const id of ROUTE.filter((c) => !open.includes(c))) {
    for (const rule of loadCountryPack(id, { includePending: false })?.grammarRules ?? []) {
      expect(document.querySelector(`li[data-rule="${rule.id}"]`), `${rule.id} of the closed country ${id}`).toBeNull();
    }
  }
  expect(document.querySelectorAll("li[data-rule]").length).toBeGreaterThanOrEqual(shown.size);
  await setHash("#today");
}

async function checkJournal(open: CountryId[], current: CountryId): Promise<void> {
  await setHash("#journal");
  await screen.findByRole("heading", { level: 1, name: t("journal.title") });
  await waitFor(() => expect(screen.getByTestId(`country-${current}`)).toBeTruthy());
  for (const id of ROUTE) {
    const want = id === current ? "active" : open.includes(id) ? "open" : "locked";
    expect(screen.getByTestId(`country-${id}`).getAttribute("data-state"), `Journal: ${id}`).toBe(want);
  }
  await setHash("#today");
}

// ---- the route -------------------------------------------------------------------------

let learner: Learner;
let started = 0;
const times: Record<string, number> = {};

beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  missingSeen = [];
  observer = new MutationObserver(recordMissing);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.location.hash = "";
});

afterAll(() => {
  observer?.disconnect();
  console.info(`journey screens: ${((Date.now() - started) / 1000).toFixed(1)} s in total\n${Object.entries(times).map(([k, v]) => `${k}: ${(v / 1000).toFixed(1)} s`).join("\n")}`);
});

beforeAll(async () => {
  started = Date.now();
  const start = await startOfCountry("switzerland");
  learner = start.learner;
}, TOTAL_TIMEOUT_MS);

/** Make a fresh render of App on the store, as a learner who opens the app on a new day. */
function mount(env: Env): void {
  cleanup();
  window.location.hash = "";
  render(<App store={env.store} />);
}

function envFor(): Env {
  const { store, counter } = countWrites(learner.store);
  return { learner, counter, store, forced: { left: 0, words: [] }, stats: newStats() };
}

/** Bring the logic learner to the first learning day of a country. */
async function reach(country: CountryId): Promise<void> {
  for (let i = 0; i < 600 && (await currentCountry(learner)) !== country; i++) {
    await runLearningDay(learner);
    nextStudyDay(learner);
  }
  expect(await currentCountry(learner)).toBe(country);
}

describe("the scripted learner on the real screens", () => {
  it(
    "switzerland: a full day, then more days with a repeated spelling error and its practice",
    async () => {
      const t0 = Date.now();
      const env = envFor();
      expect(await currentCountry(learner)).toBe("switzerland");
      mount(env);
      env.forced.left = 3;
      const first = await openDay(env, { country: "switzerland", first: true });
      await checkJournal(["switzerland"], "switzerland");
      const progressFrom = env.stats.progress.length;
      await playDay(env, first);
      checkProgressCounter(env, progressFrom);
      expect(env.stats.sets).toBeGreaterThan(0);
      expect(env.forced.words.length, "day 1: words misspelt on purpose").toBeGreaterThan(0);
      expectClean("switzerland day 1");

      // The pattern repeats on day 2. Support for it follows; its practice is planned within 3
      // learning days (the guarantee T1 checks), so days go on until it shows on Today.
      const patternWords = new Set(env.forced.words);
      let practiceShown = false;
      for (let day = 2; day <= 5 && !practiceShown; day++) {
        nextStudyDay(learner);
        env.forced.left = day === 2 ? 3 : 0;
        env.forced.words = [];
        await click(env, screen.getByRole("button", { name: t("report.nextDay") }), "next learning day");
        const plan = await openDay(env, { country: "switzerland", first: false });
        expect(plan.seq).toBe(day);
        const spelling = plan.tasks.filter((x) => parseSpellingTask(x.taskId)?.kind === "practice");
        practiceShown = spelling.length > 0;
        const rulesBefore = env.stats.spellingRules;
        await playDay(env, plan);
        if (day === 2) {
          for (const w of env.forced.words) patternWords.add(w);
          expect(env.forced.words.length, "day 2: words misspelt on purpose").toBeGreaterThan(0);
          expect(patternWords.size, "the pattern appears in two different words").toBeGreaterThanOrEqual(2);
        }
        if (practiceShown) {
          // The rule card of the targeted practice was on screen, and the report names the pattern.
          expect(env.stats.spellingRules, "spelling rule card").toBeGreaterThan(rulesBefore);
          expect(env.stats.spellingTitles, "the rule of the pattern").toContain(t("spelling.rule.double_missing.title"));
        }
        expectClean(`switzerland day ${day}`);
      }
      expect(practiceShown, "targeted spelling practice shown on Today within 3 days of the pattern").toBe(true);
      await checkNotebook(env, ["switzerland"]);
      expectClean("switzerland notebook");
      times.switzerland = Date.now() - t0;
    },
    TOTAL_TIMEOUT_MS,
  );

  for (const country of ["england", "italy", "japan"] as const) {
    it(
      `${country}: the transition is shown and a full day goes through the screens`,
      async () => {
        const t0 = Date.now();
        nextStudyDay(learner);
        await reach(country);
        const env = envFor();
        const open = ROUTE.slice(0, ROUTE.indexOf(country) + 1) as CountryId[];
        mount(env);
        const plan = await openDay(env, { country, first: true });
        await checkJournal(open, country);
        await waitToday();
        const progressFrom = env.stats.progress.length;
        await playDay(env, plan);
        checkProgressCounter(env, progressFrom);
        expect(env.stats.gameItems + env.stats.grammarLessons + env.stats.assessments, "games, grammar or assessment ran").toBeGreaterThan(0);
        expectClean(`${country} day`);
        await checkNotebook(env, open);
        expectClean(`${country} notebook`);
        times[country] = Date.now() - t0;
      },
      TOTAL_TIMEOUT_MS,
    );
  }
});
