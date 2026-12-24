import { queryOptions } from "@tanstack/react-query";
import { getDiffColors, getFilePatch } from "~/server/fns/diff.ts";
import type { RepoKey } from "./index.ts";

/** Wessen Diff: ein Pull Request mit seinem Kopf oder ein Commit; der Stand gehört in den Schlüssel */
export type DiffOrigin = RepoKey & { sha: string; pull?: number };

/** Patch einer nachgeladenen Datei; ändert sich nicht, solange der Stand gleich bleibt */
export const filePatchQuery = ({ owner, repo, sha, pull }: DiffOrigin, path: string) =>
  queryOptions({
    queryKey: ["file-patch", owner, repo, sha, pull ?? 0, path],
    queryFn: () => getFilePatch({ data: pull ? { owner, repo, pull, path } : { owner, repo, sha, path } }),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Syntaxfarben der mitgeschickten Patches; ohne sie bleibt der Diff einfarbig, ein Fehler stört deshalb nicht */
export const diffColorsQuery = ({ owner, repo, sha, pull }: DiffOrigin) =>
  queryOptions({
    queryKey: ["diff-colors", owner, repo, sha, pull ?? 0],
    queryFn: () => getDiffColors({ data: { owner, repo, sha, pull } }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
