import { queryOptions } from "@tanstack/react-query";
import { getForkSync, listForks, listForkTargets } from "~/server/fns/forks.ts";

/** Abfragen zu den Forks eines Repos (Aufbau wie in src/queries/index.ts) */

type RepoKey = { owner: string; repo: string };

export const forksQuery = ({ owner, repo, page }: RepoKey & { page: number }) =>
  queryOptions({
    queryKey: ["forks", owner, repo, page],
    queryFn: () => listForks({ data: { owner, repo, page } }),
  });

/** Wohin die angemeldete Person forken kann; erst geladen, wenn das Formular aufgeht */
export const forkTargetsQuery = ({ owner }: { owner: string }) =>
  queryOptions({ queryKey: ["fork-targets", owner], queryFn: () => listForkTargets({ data: { owner } }) });

export const forkSyncQuery = ({ owner, repo, branch }: RepoKey & { branch: string }) =>
  queryOptions({
    queryKey: ["fork-sync", owner, repo, branch],
    queryFn: () => getForkSync({ data: { owner, repo, branch } }),
  });
