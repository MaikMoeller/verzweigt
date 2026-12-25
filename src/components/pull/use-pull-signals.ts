import { useQuery } from "@tanstack/react-query";
import { withSignals } from "~/lib/pull-filters.ts";
import type { PullList, PullSummary } from "~/lib/pull-list-types.ts";
import { pullSignalsQuery } from "~/queries/pull-list.ts";

/** Ob Prüfungen und Reviews der Zeilen schon da sind, noch laden oder sich nicht laden ließen */
export type SignalState = "ready" | "loading" | "error";

/** Die Zeilen der Liste sofort, Prüfungen und Reviews der offenen, sobald sie nachgeladen sind */
export function usePullSignals(
  repo: { owner: string; repo: string },
  list: PullList,
): { pulls: PullSummary[]; state: SignalState; retry: () => void } {
  const { data, isError, refetch } = useQuery(pullSignalsQuery({ ...repo, pulls: list.open }));
  const state = data || list.open.length === 0 ? "ready" : isError ? "error" : "loading";
  return { pulls: withSignals(list.items, data), state, retry: () => void refetch() };
}
