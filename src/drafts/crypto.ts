export class DraftDecryptError extends Error {
  constructor() {
    super("Draft could not be decrypted");
    this.name = "DraftDecryptError";
  }
}

const UUID_RE = /^[0-9a-f-]{36}$/i;
const IV_BYTES = 12;
const KEY_BYTES = 32;
const encoder = new TextEncoder();

function aad(draftId: string, version: number): Uint8Array<ArrayBuffer> {
  if (typeof draftId !== "string" || !UUID_RE.test(draftId)) {
    throw new Error("Invalid draft id");
  }
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("Invalid draft version");
  }
  return encoder.encode(`${draftId}:${version}`);
}

export async function importDraftKey(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.length !== KEY_BYTES) {
    throw new Error("Draft key must be exactly 32 bytes");
  }
  return globalThis.crypto.subtle.importKey(
    "raw",
    raw.slice(),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptDraft(
  key: CryptoKey,
  draftId: string,
  version: number,
  text: string,
): Promise<{ iv: Uint8Array; ciphertext: Uint8Array }> {
  const additionalData = aad(draftId, version);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const buf = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData, tagLength: 128 },
    key,
    encoder.encode(text),
  );
  return { iv, ciphertext: new Uint8Array(buf) };
}

export async function decryptDraft(
  key: CryptoKey,
  draftId: string,
  version: number,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<string> {
  const additionalData = aad(draftId, version);
  try {
    if (iv.length !== IV_BYTES) throw new Error("bad iv");
    const buf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv.slice(), additionalData, tagLength: 128 },
      key,
      ciphertext.slice(),
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    throw new DraftDecryptError();
  }
}
