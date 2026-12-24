import { queryOptions } from "@tanstack/react-query";
import type { PullRef } from "~/lib/pull-list-types.ts";
import { listPullSignals, listPulls } from "~/server/fns/pulls.ts";
import type { IssueFilters, RepoKey } from "./index.ts";

/** Pull Requests ohne Prüfungen und Reviews; die Schnellfilter wirken im Browser auf die Seite und fehlen im Schlüssel */
export const pullListQuery = ({ owner, repo, ...filters }: RepoKey & Omit<IssueFilters, "type">) =>
  queryOptions({
    queryKey: ["pull-list", owner, repo, filters],
    queryFn: () => listPulls({ data: { owner, repo, ...filters } }),
  });

/** Prüfungen und Reviews zu den offenen Zeilen, nachgeladen; der Schlüssel beginnt wie der der Liste und veraltet mit ihr */
export const pullSignalsQuery = ({ owner, repo, pulls }: RepoKey & { pulls: PullRef[] }) =>
  queryOptions({
    queryKey: ["pull-list", owner, repo, "signals", pulls],
    queryFn: () => listPullSignals({ data: { owner, repo, pulls } }),
    enabled: pulls.length > 0,
  });
