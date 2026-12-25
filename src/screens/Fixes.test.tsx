// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
