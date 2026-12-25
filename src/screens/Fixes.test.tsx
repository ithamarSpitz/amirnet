// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.tsx";
import { createMemoryStore } from "../data/memoryStore.ts";
import { t } from "../i18n/index.ts";
import { Fixes } from "./Fixes.tsx";

beforeEach(() => {
  URL.createObjectURL = () => `blob:test/${Math.random()}`;
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  window.location.hash = "";
});

// A clock that moves on each reading, so a team reply is newer than the report.
const mk = () => {
  let ms = Date.parse("2026-12-20T10:00:00Z");
  return createMemoryStore({ now: () => new Date((ms += 1000)) });
};
const png = (name = "a.png", size = 10, type = "image/png") =>
  new File([new Uint8Array(size)], name, { type });

async function sendReport(store: ReturnType<typeof mk>, body: string, shot?: File) {
  fireEvent.click(await screen.findByRole("button", { name: t("fixes.new") }));
  fireEvent.change(screen.getByLabelText(t("fixes.form.body")), { target: { value: body } });
  if (shot) fireEvent.change(screen.getByLabelText(t("fixes.form.screenshot")), { target: { files: [shot] } });
  fireEvent.click(screen.getByRole("button", { name: t("fixes.form.send") }));
  await screen.findByText(t("fixes.thread.back"));
  return (await store.listFixReports())[0]!;
}

describe("Fixes", () => {
  it("explains the page when empty", async () => {
    render(<Fixes store={mk()} onChanged={() => {}} />);
    expect(await screen.findByText(t("fixes.empty"))).toBeTruthy();
  });

  it("submits without a screenshot and opens the thread", async () => {
    const store = mk();
    render(<Fixes store={store} onChanged={() => {}} />);
    const r = await sendReport(store, "button error");
    expect(r.kind).toBe("bug");
    const th = await store.getFixThread(r.id);
    expect(th.report.screenshotPath).toBeNull();
    expect(screen.getByText("button error")).toBeTruthy();
  });

  it("submits with a screenshot, previews and removes it", async () => {
    const store = mk();
    render(<Fixes store={store} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: t("fixes.new") }));
    const input = screen.getByLabelText(t("fixes.form.screenshot")) as HTMLInputElement;
    expect(input.accept).toBe("image/png,image/jpeg,image/webp");
    fireEvent.change(input, { target: { files: [png()] } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.image.remove") }));
    expect(screen.queryByRole("button", { name: t("fixes.image.remove") })).toBeNull();
    fireEvent.change(input, { target: { files: [png()] } });
    fireEvent.change(screen.getByLabelText(t("fixes.form.body")), { target: { value: "bug" } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.form.send") }));
    await screen.findByText(t("fixes.thread.back"));
    const [r] = await store.listFixReports();
    expect((await store.getFixThread(r!.id)).report.screenshotPath).not.toBeNull();
  });

  it("rejects a file over 5 MB and a wrong type", async () => {
    render(<Fixes store={mk()} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: t("fixes.new") }));
    const input = screen.getByLabelText(t("fixes.form.screenshot"));
    fireEvent.change(input, { target: { files: [png("big.png", 5 * 1024 * 1024 + 1)] } });
    expect((await screen.findByRole("alert")).textContent).toBe(t("fixes.image.invalid"));
    expect(screen.queryByRole("button", { name: t("fixes.image.remove") })).toBeNull();
    fireEvent.change(input, { target: { files: [png("a.gif", 10, "image/gif")] } });
    expect(screen.getByRole("alert").textContent).toBe(t("fixes.image.invalid"));
    expect(screen.queryByRole("button", { name: t("fixes.image.remove") })).toBeNull();
  });

  it("lists status and unread, and a team reply clears on opening", async () => {
    const store = mk();
    const id = await store.submitFixReport({ kind: "suggestion", body: "x".repeat(100) });
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "explained text", newStatus: "explained" });
    render(<Fixes store={store} onChanged={() => {}} />);
    const item = await screen.findByRole("button", { name: /x{80}/ });
    expect(within(item).getByText(t("fixes.status.explained"))).toBeTruthy();
    expect(within(item).getByText(t("fixes.unread"))).toBeTruthy();
    expect(await store.fixUnreadCount()).toBe(1);
    fireEvent.click(item);
    await screen.findByText("explained text");
    await waitFor(async () => expect(await store.fixUnreadCount()).toBe(0));
  });

  it("proposal: Approve moves to approved; Comment appends", async () => {
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "b" });
    await store.teamPostFixMessage({ reportId: id, kind: "proposal", body: "proposal text", newStatus: "proposed" });
    render(<Fixes store={store} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /b/ }));
    await screen.findByText("proposal text");
    fireEvent.click(screen.getByRole("button", { name: t("fixes.comment") }));
    fireEvent.change(screen.getByLabelText(t("fixes.comment.label")), { target: { value: "other idea" } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.composer.send") }));
    await screen.findByText("other idea");
    fireEvent.click(screen.getByRole("button", { name: t("fixes.approve") }));
    await waitFor(async () => expect((await store.getFixThread(id)).report.status).toBe("approved"));
    await waitFor(() => expect(screen.queryByRole("button", { name: t("fixes.approve") })).toBeNull());
  });

  it("composer sends text and image; team images show", async () => {
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "b" });
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "mockup", image: png("m.png") });
    render(<Fixes store={store} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /b/ }));
    const open = await screen.findByRole("link", { name: t("fixes.image.open") });
    expect(open.getAttribute("href")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(t("fixes.composer.label")), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.composer.send") }));
    await screen.findByText("hi");
    fireEvent.change(screen.getByLabelText(t("fixes.image.attach")), { target: { files: [png("c.png")] } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.composer.send") }));
    await waitFor(async () => {
      const msgs = (await store.getFixThread(id)).messages;
      expect(msgs.filter((m) => m.author === "learner" && m.imagePath)).toHaveLength(1);
    });
    await waitFor(() => expect(screen.getAllByRole("link", { name: t("fixes.image.open") })).toHaveLength(2));
    expect(document.body.textContent).not.toContain("[[");
  });
});

describe("open fix thread refresh", () => {
  async function openThread() {
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "open report" });
    const onChanged = vi.fn();
    const result = render(<Fixes store={store} onChanged={onChanged} view={{ kind: "thread", id }} />);
    await act(async () => {});
    expect(screen.getByText("open report")).toBeTruthy();
    return { store, id, onChanged, ...result };
  }

  it("shows a new team message after 30 seconds and clears its badge", async () => {
    vi.useFakeTimers();
    const { store, id, onChanged } = await openThread();
    onChanged.mockClear();
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "poll reply" });
    expect(await store.fixUnreadCount()).toBe(1);

    await act(async () => vi.advanceTimersByTimeAsync(30_000));

    expect(screen.getByText("poll reply")).toBeTruthy();
    expect(await store.fixUnreadCount()).toBe(0);
    expect(onChanged).toHaveBeenCalled();
  });

  it("refreshes immediately when the tab becomes visible and shows proposal actions", async () => {
    vi.useFakeTimers();
    let visibility: DocumentVisibilityState = "hidden";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    const { store, id } = await openThread();
    await store.teamPostFixMessage({
      reportId: id,
      kind: "proposal",
      body: "visible proposal",
      newStatus: "proposed",
    });

    visibility = "visible";
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));

    expect(screen.getByText("visible proposal")).toBeTruthy();
    expect(screen.getByRole("button", { name: t("fixes.approve") })).toBeTruthy();
    expect(screen.getByRole("button", { name: t("fixes.comment") })).toBeTruthy();
  });

  it("does not reload while hidden", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "hidden report" });
    const getThread = vi.spyOn(store, "getFixThread");
    render(<Fixes store={store} onChanged={() => {}} view={{ kind: "thread", id }} />);
    await act(async () => {});
    expect(getThread).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(90_000));

    expect(getThread).toHaveBeenCalledTimes(1);
  });

  it("keeps a draft comment and its chosen image through a reload", async () => {
    vi.useFakeTimers();
    const { store, id } = await openThread();
    const draft = screen.getByLabelText(t("fixes.composer.label")) as HTMLTextAreaElement;
    fireEvent.change(draft, { target: { value: "unfinished thought" } });
    fireEvent.change(screen.getByLabelText(t("fixes.image.attach")), { target: { files: [png("draft.png")] } });
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "new while drafting" });

    await act(async () => vi.advanceTimersByTimeAsync(30_000));

    expect(draft.value).toBe("unfinished thought");
    expect(screen.getByText("draft.png")).toBeTruthy();
    expect(screen.getByText("new while drafting")).toBeTruthy();
  });

  it("cleans up its timer when unmounted", async () => {
    vi.useFakeTimers();
    const { store, unmount } = await openThread();
    const getThread = vi.spyOn(store, "getFixThread");
    unmount();

    await act(async () => vi.advanceTimersByTimeAsync(60_000));

    expect(getThread).not.toHaveBeenCalled();
  });

  it("keeps the current thread, shows no error and retries on the next tick after a failed reload", async () => {
    vi.useFakeTimers();
    const { store, id } = await openThread();
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "after failure" });
    vi.spyOn(store, "getFixThread").mockRejectedValueOnce(new Error("offline"));

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.getByText("open report")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("after failure")).toBeNull();

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.getByText("after failure")).toBeTruthy();
    expect(await store.fixUnreadCount()).toBe(0);
  });

  it("reloads when the window regains focus", async () => {
    vi.useFakeTimers();
    const { store, id } = await openThread();
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "focus reply" });

    await act(async () => window.dispatchEvent(new Event("focus")));

    expect(screen.getByText("focus reply")).toBeTruthy();
  });

  it("never runs two reloads at the same time", async () => {
    vi.useFakeTimers();
    const { store } = await openThread();
    const real = store.getFixThread.bind(store);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const getThread = vi.spyOn(store, "getFixThread").mockImplementation(async (rid) => {
      await gate;
      return real(rid);
    });

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(getThread).toHaveBeenCalledTimes(1);
    release();
    await act(async () => {});
  });

  it("marks the thread seen when a background reload recovers from a failed first load", async () => {
    vi.useFakeTimers();
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "late report" });
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "waiting reply" });
    vi.spyOn(store, "getFixThread").mockRejectedValueOnce(new Error("offline"));
    const onChanged = vi.fn();
    render(<Fixes store={store} onChanged={onChanged} view={{ kind: "thread", id }} />);
    await act(async () => {});
    expect(screen.getByRole("alert")).toBeTruthy();

    await act(async () => vi.advanceTimersByTimeAsync(30_000));

    expect(screen.getByText("waiting reply")).toBeTruthy();
    expect(await store.fixUnreadCount()).toBe(0);
  });

  it("keeps a proposal comment draft visible when the proposal is superseded during a reload", async () => {
    vi.useFakeTimers();
    const store = mk();
    const id = await store.submitFixReport({ kind: "bug", body: "open report" });
    await store.teamPostFixMessage({ reportId: id, kind: "proposal", body: "the plan", newStatus: "proposed" });
    render(<Fixes store={store} onChanged={() => {}} view={{ kind: "thread", id }} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: t("fixes.comment") }));
    fireEvent.change(screen.getByLabelText(t("fixes.comment.label")), { target: { value: "my objection" } });
    await store.teamPostFixMessage({ reportId: id, kind: "status", body: "working on it", newStatus: "in_progress" });

    await act(async () => vi.advanceTimersByTimeAsync(30_000));

    expect(screen.getByText("working on it")).toBeTruthy();
    expect((screen.getByLabelText(t("fixes.composer.label")) as HTMLTextAreaElement).value).toBe("my objection");
  });
});

describe("Fixes badge in the app", () => {
  it("shows the unread count, and opening the thread clears it", async () => {
    const store = mk();
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    const id = await store.submitFixReport({ kind: "bug", body: "broken thing" });
    await store.teamPostFixMessage({ reportId: id, kind: "reply", body: "team answer" });
    window.location.hash = "#fixes";
    render(<App store={store} />);
    const name = `${t("fixes.badge")}: 1`;
    expect((await screen.findAllByRole("img", { name })).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole("button", { name: /broken thing/ }));
    await screen.findByText("team answer");
    await waitFor(() => expect(screen.queryAllByRole("img", { name })).toHaveLength(0));
    expect(document.body.textContent).not.toContain("[[");
  });
});

describe("Fixes file button", () => {
  it("shows a Hebrew button, the file name, and removes it", async () => {
    render(<Fixes store={mk()} onChanged={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: t("fixes.new") }));
    expect(screen.getByText(t("fixes.file.choose"))).toBeTruthy();
    expect(screen.getByText(t("fixes.file.none"))).toBeTruthy();
    const input = screen.getByLabelText(t("fixes.form.screenshot")) as HTMLInputElement;
    expect(input.type).toBe("file");
    fireEvent.change(input, { target: { files: [png("my shot.png")] } });
    const name = screen.getByText("my shot.png");
    expect(name.getAttribute("dir")).toBe("auto");
    expect(screen.queryByText(t("fixes.file.none"))).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: t("fixes.image.remove") }));
    expect(screen.queryByText("my shot.png")).toBeNull();
    expect(screen.getByText(t("fixes.file.none"))).toBeTruthy();
    expect(screen.getByLabelText(t("fixes.form.screenshot"))).toBeTruthy();
  });
});

describe("Fixes routes in the app", () => {
  async function setup() {
    const store = mk();
    await store.saveSettings({ examDate: null, simulationWeekday: 5, reminderTime: "20:00" });
    const id = await store.submitFixReport({ kind: "bug", body: "broken thing" });
    return { store, id };
  }
  const navLink = () =>
    within(screen.getByRole("navigation", { name: t("app.nav") })).getByRole("link", { name: new RegExp(t("nav.fixes")) });

  it("the nav item returns from a thread to the list; the item stays highlighted", async () => {
    const { store } = await setup();
    window.location.hash = "#fixes";
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: /broken thing/ }));
    await screen.findByText(t("fixes.thread.back"));
    expect(window.location.hash).toMatch(/^#fixes\/.+/);
    expect(navLink().getAttribute("aria-current")).toBe("page");
    fireEvent.click(navLink());
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await screen.findByText(t("fixes.intro"));
    expect(window.location.hash).toBe("#fixes");
  });

  it("a reload on #fixes/<id> shows the thread, and Back to list works", async () => {
    const { store, id } = await setup();
    window.location.hash = `#fixes/${id}`;
    render(<App store={store} />);
    await screen.findByText("broken thing");
    fireEvent.click(await screen.findByText(t("fixes.thread.back")));
    await screen.findByText(t("fixes.intro"));
    expect(window.location.hash).toBe("#fixes");
  });

  it("the browser Back button returns from a thread to the list", async () => {
    const { store } = await setup();
    window.history.replaceState(null, "", "#fixes");
    render(<App store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: /broken thing/ }));
    await screen.findByText(t("fixes.thread.back"));
    expect(window.location.hash).toMatch(/^#fixes\/.+/);
    await act(async () => window.history.back());
    await waitFor(() => expect(window.location.hash).toBe("#fixes"));
    expect(await screen.findByText(t("fixes.intro"))).toBeTruthy();
  });

  it("does not expose the e2e hook in the default mode, including in demo mode", async () => {
    window.location.hash = "#fixes";
    render(<App />);
    await screen.findByText(t("app.demo"));
    expect((window as unknown as { __amirnetE2E?: unknown }).__amirnetE2E).toBeUndefined();
  });

  it("the e2e demo hook delegates a team message and refreshes the badge without reload", async () => {
    vi.stubEnv("MODE", "e2e");
    window.location.hash = "#fixes";
    render(<App />);
    await screen.findByText(t("setup.title"));
    fireEvent.change(screen.getByLabelText(t("setup.weekday")), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(t("setup.reminder")), { target: { value: "20:00" } });
    fireEvent.click(screen.getByRole("button", { name: t("setup.save") }));
    fireEvent.click(await screen.findByRole("button", { name: t("fixes.new") }));
    fireEvent.change(screen.getByLabelText(t("fixes.form.body")), { target: { value: "demo report" } });
    fireEvent.click(screen.getByRole("button", { name: t("fixes.form.send") }));
    await screen.findByText(t("fixes.thread.back"));
    const reportId = window.location.hash.slice("#fixes/".length);
    expect(reportId).toMatch(/^[0-9a-f-]{36}$/);
    const hook = await waitFor(() => {
      const h = (window as unknown as { __amirnetE2E?: { teamPostFixMessage(m: object): Promise<string> } }).__amirnetE2E;
      expect(h).toBeDefined();
      return h!;
    });
    const messageId = await hook.teamPostFixMessage({ reportId, kind: "reply", body: "team answer" });
    expect(messageId).toMatch(/^[0-9a-f-]{36}$/);
    const badgeName = `${t("fixes.badge")}: 1`;
    await waitFor(() => expect(screen.getAllByRole("img", { name: badgeName }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByText(t("fixes.thread.back")));
    fireEvent.click(await screen.findByRole("button", { name: /demo report/ }));
    expect(await screen.findByText("team answer")).toBeTruthy();
  });
});
