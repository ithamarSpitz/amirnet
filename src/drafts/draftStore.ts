// The one port the app uses to reach the draft vault (DEC-18, DEC-27).

export type DraftInfo = {
  draftId: string;
  taskSlotId: string;
  createdAt: Date;
  expiresAt: Date;
};

export type DraftVersion = {
  version: number;
  iv: Uint8Array;
  ciphertext: Uint8Array;
  savedAt: Date;
};

export interface DraftStore {
  startDraft(taskSlotId: string): Promise<DraftInfo & { key: Uint8Array }>;
  getKey(draftId: string): Promise<Uint8Array>;
  saveVersion(
    draftId: string,
    version: number,
    iv: Uint8Array,
    ciphertext: Uint8Array,
  ): Promise<{ savedAt: Date }>;
  getLatest(draftId: string): Promise<DraftVersion | null>;
  listDrafts(): Promise<(DraftInfo & { latestVersion: number | null })[]>;
  serverNow(): Promise<Date>;
}
