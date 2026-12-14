// Encrypted drafts kept in IndexedDB (spec §10, Q09). Ciphertext only: no key, no plaintext.

export type LocalDraft = {
  draftId: string;
  writerId: string;
  contentHash: string;
  version: number;
  baseVersion: number;
  iv: Uint8Array;
  ciphertext: Uint8Array;
  expiresAt: string;
  savedAt: string;
  sync: "local" | "cloud";
};

export type LocalDraftErrorCode = "unavailable" | "quota" | "write_failed";

export class LocalDraftError extends Error {
  readonly code: LocalDraftErrorCode;
  constructor(code: LocalDraftErrorCode, options?: { cause?: unknown }) {
    super(`Local draft storage error: ${code}`, options);
    this.name = "LocalDraftError";
    this.code = code;
  }
}

export type LocalDrafts = {
  put(d: LocalDraft): Promise<void>;
  markCloudIfMatch(
    draftId: string,
    expected: Pick<LocalDraft, "writerId" | "contentHash" | "version">,
  ): Promise<boolean>;
  get(draftId: string): Promise<LocalDraft | undefined>;
  list(): Promise<LocalDraft[]>;
  delete(draftId: string): Promise<void>;
  deleteExpired(serverNow: Date): Promise<number>;
};

const DB_NAME = "amirnet-drafts";
const STORE = "drafts";

function isQuota(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { name?: unknown }).name === "QuotaExceededError"
  );
}

function mapWriteError(e: unknown): LocalDraftError {
  if (e instanceof LocalDraftError) return e;
  return new LocalDraftError(isQuota(e) ? "quota" : "write_failed", { cause: e });
}

function mapReadError(e: unknown): LocalDraftError {
  if (e instanceof LocalDraftError) return e;
  return new LocalDraftError("unavailable", { cause: e });
}

function openDb(factory: IDBFactory | undefined): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new LocalDraftError("unavailable"));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(DB_NAME, 1);
    } catch (e) {
      reject(new LocalDraftError("unavailable", { cause: e }));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "draftId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new LocalDraftError("unavailable", { cause: req.error }));
    req.onblocked = () => reject(new LocalDraftError("unavailable"));
  });
}

/** Runs one transaction; resolves with `result()` only after the transaction completes. */
function run<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  map: (e: unknown) => LocalDraftError,
  work: (store: IDBObjectStore) => (() => T) | void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, mode);
    } catch (e) {
      reject(map(e));
      return;
    }
    let result: (() => T) | void = undefined;
    // `tx.error` is null while a request-level error bubbles; keep the request's own error.
    let failure: unknown = undefined;
    tx.oncomplete = () => resolve(result?.() as T);
    tx.onerror = (ev) => {
      failure ??= (ev.target as IDBRequest | null)?.error ?? tx.error;
    };
    tx.onabort = () => reject(map(failure ?? tx.error));
    try {
      result = work(tx.objectStore(STORE));
    } catch (e) {
      // A synchronous throw must abort, or the empty transaction would still commit.
      reject(map(e));
      try {
        tx.abort();
      } catch {
        // already finished
      }
    }
  });
}

function request<R>(req: IDBRequest<R>): () => R {
  return () => req.result;
}

export async function openLocalDrafts(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<LocalDrafts> {
  const db = await openDb(factory);
  return {
    put: (d) =>
      run<void>(db, "readwrite", mapWriteError, (s) => {
        s.put(d);
      }),
    markCloudIfMatch: (draftId, expected) =>
      new Promise<boolean>((resolve, reject) => {
        let matched = false;
        run<void>(db, "readwrite", mapWriteError, (s) => {
          const get = s.get(draftId);
          get.onsuccess = () => {
            const current = get.result as LocalDraft | undefined;
            if (
              !current ||
              current.writerId !== expected.writerId ||
              current.contentHash !== expected.contentHash ||
              current.version !== expected.version
            ) {
              return;
            }
            matched = true;
            s.put({
              ...current,
              baseVersion: current.version,
              sync: "cloud",
            });
          };
        }).then(() => resolve(matched), reject);
      }),
    get: (draftId) =>
      run<LocalDraft | undefined>(db, "readonly", mapReadError, (s) =>
        request<LocalDraft | undefined>(s.get(draftId)),
      ),
    list: () =>
      run<LocalDraft[]>(db, "readonly", mapReadError, (s) =>
        request<LocalDraft[]>(s.getAll()),
      ),
    delete: (draftId) =>
      run<void>(db, "readwrite", mapReadError, (s) => {
        s.delete(draftId);
      }),
    deleteExpired: (serverNow) =>
      new Promise<number>((resolve, reject) => {
        const now = serverNow.getTime();
        let count = 0;
        run<void>(db, "readwrite", mapReadError, (s) => {
          const cur = s.openCursor();
          cur.onsuccess = () => {
            const c = cur.result;
            if (!c) return;
            const rec = c.value as LocalDraft;
            if (Date.parse(rec.expiresAt) <= now) {
              c.delete();
              count += 1;
            }
            c.continue();
          };
        }).then(() => resolve(count), reject);
      }),
  };
}

export async function requestPersistence(): Promise<"granted" | "denied" | "unavailable"> {
  const storage = typeof navigator === "undefined" ? undefined : navigator.storage;
  if (!storage || typeof storage.persist !== "function") return "unavailable";
  try {
    if (typeof storage.persisted === "function" && (await storage.persisted())) {
      return "granted";
    }
    return (await storage.persist()) ? "granted" : "denied";
  } catch {
    return "unavailable";
  }
}
