import { describe, expect, it } from "vitest";
import {
  DraftDecryptError,
  decryptDraft,
  encryptDraft,
  importDraftKey,
} from "./crypto";

const ID = "123e4567-e89b-12d3-a456-426614174000";
const OTHER_ID = "123e4567-e89b-12d3-a456-426614174001";

function rawKey(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

describe("draft crypto", () => {
  it("round-trips ascii, empty and long emoji text", async () => {
    const key = await importDraftKey(rawKey(1));
    const long = "a😀b".repeat(6667).slice(0, 20000) + "😀";
    for (const text of ["hello world", "", long]) {
      const { iv, ciphertext } = await encryptDraft(key, ID, 1, text);
      expect(await decryptDraft(key, ID, 1, iv, ciphertext)).toBe(text);
    }
  });

  it("fails on tamper, wrong version, wrong id, wrong key", async () => {
    const key = await importDraftKey(rawKey(1));
    const { iv, ciphertext } = await encryptDraft(key, ID, 1, "secret");
    const flipped = ciphertext.slice();
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    await expect(decryptDraft(key, ID, 1, iv, flipped)).rejects.toBeInstanceOf(
      DraftDecryptError,
    );
    await expect(
      decryptDraft(key, ID, 2, iv, ciphertext),
    ).rejects.toBeInstanceOf(DraftDecryptError);
    await expect(
      decryptDraft(key, OTHER_ID, 1, iv, ciphertext),
    ).rejects.toBeInstanceOf(DraftDecryptError);
    const other = await importDraftKey(rawKey(2));
    await expect(
      decryptDraft(other, ID, 1, iv, ciphertext),
    ).rejects.toBeInstanceOf(DraftDecryptError);
  });

  it("throws DraftDecryptError for a wrong-length iv, without leaking text", async () => {
    const key = await importDraftKey(rawKey(1));
    const { ciphertext } = await encryptDraft(key, ID, 1, "secret");
    const err = await decryptDraft(key, ID, 1, new Uint8Array(8), ciphertext).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(DraftDecryptError);
    expect((err as Error).message).not.toContain("secret");
  });

  it("uses a distinct iv for each of 1000 encryptions", async () => {
    const key = await importDraftKey(rawKey(1));
    const ivs = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const { iv } = await encryptDraft(key, ID, 1, "same");
      expect(iv.length).toBe(12);
      ivs.add(Array.from(iv).join(","));
    }
    expect(ivs.size).toBe(1000);
  });

  it("makes keys non-extractable and refuses wrong lengths", async () => {
    const key = await importDraftKey(rawKey(1));
    expect(key.extractable).toBe(false);
    await expect(globalThis.crypto.subtle.exportKey("raw", key)).rejects.toThrow();
    await expect(importDraftKey(new Uint8Array(31))).rejects.toThrow();
    await expect(importDraftKey(new Uint8Array(33))).rejects.toThrow();
  });

  it("rejects invalid draft id and version before crypto", async () => {
    const key = await importDraftKey(rawKey(1));
    await expect(encryptDraft(key, "nope", 1, "x")).rejects.toThrow();
    for (const v of [0, -1, 1.5, Number.NaN]) {
      await expect(encryptDraft(key, ID, v, "x")).rejects.toThrow();
    }
  });
});
