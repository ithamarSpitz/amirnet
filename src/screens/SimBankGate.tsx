import { useEffect, useState, type ComponentProps } from "react";
import type { SimBank } from "../sim/bank.ts";
import { loadSimBankAsync } from "../sim/bankLoader.ts";
import { t } from "../i18n/index.ts";
import { Readiness } from "./Readiness.tsx";
import { Simulation } from "./Simulation.tsx";

type BankState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; bank: SimBank | null };

/** The bank given by the caller (null = none), or the shipped one, read on first use. */
function useBank(given: SimBank | null | undefined) {
  const [state, setState] = useState<BankState>(
    given === undefined ? { status: "loading" } : { status: "ready", bank: given },
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (given !== undefined) {
      setState({ status: "ready", bank: given });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    loadSimBankAsync().then(
      (bank) => {
        if (!cancelled) setState({ status: "ready", bank });
      },
      () => {
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [given, attempt]);
  return { state, retry: () => setAttempt((n) => n + 1) };
}

function Waiting({ state, retry }: { state: BankState; retry(): void }) {
  if (state.status === "error") {
    return (
      <div role="alert">
        <p>{t("app.error")}</p>
        <button type="button" onClick={retry}>
          {t("app.retry")}
        </button>
      </div>
    );
  }
  return <p role="status">{t("app.loading")}</p>;
}

export function SimulationScreen({
  bank,
  ...rest
}: Omit<ComponentProps<typeof Simulation>, "bank"> & { bank?: SimBank | null }) {
  const { state, retry } = useBank(bank);
  if (state.status !== "ready") return <Waiting state={state} retry={retry} />;
  return <Simulation {...rest} bank={state.bank} />;
}

export function ReadinessScreen({
  bank,
  ...rest
}: Omit<ComponentProps<typeof Readiness>, "bank"> & { bank?: SimBank | null }) {
  const { state, retry } = useBank(bank);
  if (state.status !== "ready") return <Waiting state={state} retry={retry} />;
  return <Readiness {...rest} bank={state.bank} />;
}
