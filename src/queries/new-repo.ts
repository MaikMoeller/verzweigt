import { queryOptions } from "@tanstack/react-query";
import { getImportState } from "~/server/fns/import-repo.ts";
import { getNewRepoOptions } from "~/server/fns/new-repo.ts";
import { errorCodeOf } from "~/server/forgejo/errors.ts";

/** Besitzer und Vorlagen für ein neues Repo */
export const newRepoOptionsQuery = () =>
  queryOptions({ queryKey: ["new-repo"], queryFn: () => getNewRepoOptions(), staleTime: 60_000 });

/** Ohne Anmeldung sagt Verzweigt nichts mehr zum Stand; andere Fehler können vorübergehen */
export const isImportOver = (error: Error | null) => errorCodeOf(error) === "forbidden";

/** Stand eines laufenden Imports, alle drei Sekunden, bis er fertig ist; ein alter Stand gilt nicht für den nächsten */
export const importStateQuery = ({ owner, name }: { owner: string; name: string }) =>
  queryOptions({
    queryKey: ["import", owner, name],
    queryFn: () => getImportState({ data: { owner, name } }),
    refetchInterval: ({ state }) =>
      !isImportOver(state.error) && (!state.data || state.data.state === "running") ? 3_000 : false,
    gcTime: 0,
  });
