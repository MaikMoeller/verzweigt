import { queryOptions } from "@tanstack/react-query";
import { getFileForEdit, getNewFileTarget } from "~/server/fns/file-edit.ts";

/** Seiten zum Bearbeiten, Anlegen und Löschen von Dateien; Schlüssel wie in index.ts */

type SplatKey = { owner: string; repo: string; splat: string };

/** Nie aus dem Speicher: Wer neu öffnet, will den Stand auf dem Branch bearbeiten */
const FRESH = { staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false } as const;

export const fileForEditQuery = (data: SplatKey) =>
  queryOptions({
    queryKey: ["file-edit", data.owner, data.repo, data.splat],
    queryFn: () => getFileForEdit({ data }),
    ...FRESH,
  });

export const newFileTargetQuery = (data: SplatKey) =>
  queryOptions({
    queryKey: ["file-new", data.owner, data.repo, data.splat],
    queryFn: () => getNewFileTarget({ data }),
    ...FRESH,
  });
