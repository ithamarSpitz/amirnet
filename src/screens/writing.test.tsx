// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StoreError } from "../data/learningStore.ts";
import {
  decryptDraft,
  encryptDraft,
  importDraftKey,
} from "../drafts/crypto.ts";
import type { DraftStore } from "../drafts/draftStore.ts";
import { openLocalDrafts } from "../drafts/localDrafts.ts";
import { createMemoryDraftStore } from "../drafts/memoryDraftStore.ts";
import { t } from "../i18n/index.ts";
import { Writing } from "./Writing.tsx";

afterEach(cleanup);

const T0 = new Date("2026-12-01T10:00:00.000Z");
const granted = async () => "granted" as const;

function manual() {
  let timer: (() => void | Promise<void>) | null = null;
  return {
    schedule: (fn: () => void | Promise<void>) => {
      timer = fn;
      return () => {
        if (timer === fn) timer = null;
      };
    },
    flush: async () => {
      const f = timer;
      timer = null;
      await act(async () => {
        await f?.();
      });
    },
  };
}

async function local() {
  return openLocalDrafts(new IDBFactory());
}

const status = () => screen.findByTestId("writing-status");

describe("Writing", () => {
  it("shows device-saved, then cloud-saved after the debounce; done calls onDone", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const m = manual();
    const onDone = vi.fn();
    render(
      <Writing
        store={mem}
        local={await local()}
        taskSlotId="s"
        onDone={onDone}
        schedule={m.schedule}
        persistence={granted}
      />,
    );
    const box = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
    expect(box.getAttribute("dir")).toBe("ltr");
    expect(box.getAttribute("lang")).toBe("en");
    fireEvent.change(box, { target: { value: "I saw a lake today." } });
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_device"),
      ),
    );
    expect(screen.getByTestId("word-count").textContent).toContain("5");
    const done = screen.getByRole("button", {
      name: t("writing.done"),
    }) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    await m.flush();
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_cloud"),
      ),
    );
    expect(done.disabled).toBe(false);
    fireEvent.click(done);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("an offline store shows device-only and never cloud-saved", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const store: DraftStore = {
      ...mem,
      saveVersion: async () => {
        throw new StoreError("offline");
      },
    };
    const m = manual();
    render(
      <Writing
        store={store}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        schedule={m.schedule}
        persistence={granted}
      />,
    );
    fireEvent.change(await screen.findByRole("textbox"), {
      target: { value: "one two three" },
    });
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_device"),
      ),
    );
    await m.flush();
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.device_only"),
      ),
    );
    expect(screen.queryByText(t("writing.status.saved_cloud"))).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: t("writing.done"),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("offline start shows the reconnect message and no textarea", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const store: DraftStore = {
      ...mem,
      startDraft: async () => {
        throw new StoreError("offline");
      },
    };
    render(
      <Writing
        store={store}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        persistence={granted}
      />,
    );
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.offline_locked"),
      ),
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("an expired draft shows the expired message and no text", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const store: DraftStore = {
      ...mem,
      startDraft: async () => {
        throw new StoreError("expired");
      },
    };
    render(
      <Writing
        store={store}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        persistence={granted}
      />,
    );
    await waitFor(async () =>
      expect((await status()).textContent).toBe(t("writing.status.expired")),
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("null local shows the error status and no editor", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    render(
      <Writing
        store={mem}
        local={null}
        taskSlotId="s"
        onDone={() => {}}
        persistence={granted}
      />,
    );
    expect((await status()).textContent).toBe(t("writing.status.error"));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  async function setupConflict() {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const m = manual();
    render(
      <Writing
        store={mem}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        schedule={m.schedule}
        persistence={granted}
      />,
    );
    const box = await screen.findByRole("textbox");
    fireEvent.change(box, { target: { value: "one" } });
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_device"),
      ),
    );
    await m.flush();
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_cloud"),
      ),
    );
    const info = (await mem.listDrafts())[0]!;
    const key = await importDraftKey(await mem.getKey(info.draftId));
    const enc = await encryptDraft(key, info.draftId, 2, "two-other");
    await mem.saveVersion(info.draftId, 2, enc.iv, enc.ciphertext);
    fireEvent.change(box, { target: { value: "device-two" } });
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_device"),
      ),
    );
    await m.flush();
    const dev = await screen.findByTestId("conflict-device");
    const cloud = screen.getByTestId("conflict-cloud");
    expect(dev.textContent).toContain("device-two");
    expect(cloud.textContent).toContain("two-other");
    expect(screen.queryByRole("textbox")).toBeNull();
    return mem;
  }

  it("a conflict shows both texts and choosing cloud keeps the cloud text", async () => {
    const mem = await setupConflict();
    fireEvent.click(
      screen.getByRole("button", { name: t("writing.conflict.chooseCloud") }),
    );
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_cloud"),
      ),
    );
    expect((await mem.listDrafts())[0]!.latestVersion).toBe(3);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "two-other",
    );
  });

  it("choosing the device side keeps the device text", async () => {
    const mem = await setupConflict();
    fireEvent.click(
      screen.getByRole("button", { name: t("writing.conflict.chooseDevice") }),
    );
    await waitFor(async () =>
      expect((await status()).textContent).toBe(
        t("writing.status.saved_cloud"),
      ),
    );
    const info = (await mem.listDrafts())[0]!;
    expect(info.latestVersion).toBe(3);
    const latest = (await mem.getLatest(info.draftId))!;
    const key = await importDraftKey(await mem.getKey(info.draftId));
    expect(
      await decryptDraft(key, info.draftId, 3, latest.iv, latest.ciphertext),
    ).toBe("device-two");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "device-two",
    );
  });

  it("a local write error keeps the editor and the typed text visible", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    const real = await local();
    const failing = {
      ...real,
      put: async () => {
        throw new Error("quota");
      },
    };
    render(
      <Writing
        store={mem}
        local={failing}
        taskSlotId="s"
        onDone={() => {}}
        persistence={granted}
      />,
    );
    const box = await screen.findByRole("textbox");
    fireEvent.change(box, { target: { value: "synthetic words here" } });
    await waitFor(async () =>
      expect((await status()).textContent).toBe(t("writing.status.error")),
    );
    const after = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(after.value).toBe("synthetic words here");
    expect(screen.queryByText(t("writing.status.saved_cloud"))).toBeNull();
    expect(
      (
        screen.getByRole("button", {
          name: t("writing.done"),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("warns when persistence is denied but keeps the editor", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    render(
      <Writing
        store={mem}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        persistence={async () => "denied"}
      />,
    );
    expect(await screen.findByTestId("persistence-warning")).toBeTruthy();
    expect(await screen.findByRole("textbox")).toBeTruthy();
  });

  it("no warning when persistence is granted", async () => {
    const mem = createMemoryDraftStore({ now: () => T0 });
    render(
      <Writing
        store={mem}
        local={await local()}
        taskSlotId="s"
        onDone={() => {}}
        persistence={granted}
      />,
    );
    await screen.findByRole("textbox");
    expect(screen.queryByTestId("persistence-warning")).toBeNull();
  });

  it("no tsx file contains Hebrew", () => {
    const hebrew = new RegExp(
      `[${String.fromCharCode(0x590)}-${String.fromCharCode(0x5ff)}]`,
    );
    for (const dir of ["src", "src/screens"]) {
      for (const f of readdirSync(dir).filter((n) => n.endsWith(".tsx"))) {
        expect(hebrew.test(readFileSync(`${dir}/${f}`, "utf8")), f).toBe(false);
      }
    }
  });
});
