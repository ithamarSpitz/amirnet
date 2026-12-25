import { loadSimBank, type SimBank } from "./bank.ts";

let loading: Promise<SimBank | null> | null = null;

/** The shipped simulation bank, read on first use. A failed load is retried next time. */
export function loadSimBankAsync(): Promise<SimBank | null> {
  loading ??= import("./bankFiles.ts").then(
    (module) => loadSimBank({ files: module.default }),
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}
