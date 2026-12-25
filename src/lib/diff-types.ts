/** Typen der Diffs von Commits und Pull Requests (src/server/diff.ts, src/components/DiffViewer.tsx) */

export type DiffFile = {
  oldName: string;
  newName: string;
  status: "added" | "deleted" | "modified" | "renamed";
  /** Zeilen; null, wenn Forgejo sie nicht nennt (Commit über 8 MB) */
  additions: number | null;
  deletions: number | null;
  binary: boolean;
  /** Erzeugt nach `.gitattributes` oder Name wie in Forgejo (src/lib/generated.ts) */
  generated: boolean;
  /** Patch nicht mitgeschickt, sondern beim Aufklappen je Datei nachgeladen (getFilePatch) */
  deferred: boolean;
  /** Abdruck des Patches für „angesehen“ (src/server/diff-digest.ts); ändert sich mit ihm */
  digest: string;
  /** Unified Diff dieser Datei ab der Zeile „diff --git“; leer, wenn nachgeladen wird */
  patch: string;
};

export type DiffStats = { additions: number; deletions: number; files: number };

/**
 * Dateien eines Diffs. `truncated`: über 8 MB, die Liste kommt ohne Patches aus der API; `omitted` Dateien fehlen
 * darin, weil die Liste begrenzt ist.
 */
export type LoadedDiff = { files: DiffFile[]; stats: DiffStats; truncated: boolean; omitted: number };
