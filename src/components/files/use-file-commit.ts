import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { compareSplat } from "~/lib/compare.ts";
import type { FileFailure, FileResult } from "~/lib/file-edit.ts";
import { joinSplat } from "~/lib/paths.ts";
import { m } from "~/paraglide/messages.js";
import { mutationErrorText } from "../mutation-error.ts";

const FAILURE_TEXT: Record<FileFailure, () => string> = {
  conflict: m.file_failed_conflict,
  exists: m.file_failed_exists,
  path_invalid: m.file_failed_path,
  branch_exists: m.branch_failed_exists,
  branch_invalid: m.branch_failed_name_invalid,
  protected: m.file_failed_protected,
  file_protected: m.file_failed_file_protected,
  forbidden: m.branch_failed_forbidden,
  archived: m.branch_failed_archived,
  not_found: m.file_failed_not_found,
  large: m.file_failed_large,
  unknown: m.branch_failed_unknown,
};

export type CommitTarget = { message: string; newBranch?: string };

/** Beim neuen Branch hilft „nimm einen neuen Branch“ nicht: Dann deckt eine Regel auch seinen Namen ab */
const failureText = (failure: FileFailure, target: CommitTarget | undefined) =>
  target?.newBranch && (failure === "protected" || failure === "forbidden")
    ? m.file_failed_new_branch()
    : FAILURE_TEXT[failure]();

/**
 * Ein Commit aus dem Browser. Danach führt er zur Datei (gelöscht: zum Ordner), mit neuem Branch zum Vergleich mit
 * dem Formular für einen Pull Request. `release` hebt vorher die Nachfrage nach ungespeichertem Text auf.
 */
export function useFileCommit(
  { owner, repo, branch }: { owner: string; repo: string; branch: string },
  commit: (target: CommitTarget) => Promise<FileResult>,
  { release, deleted = false }: { release?: () => void; deleted?: boolean } = {},
) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: commit,
    onSuccess: async (result, target) => {
      if (!result.ok && result.reason !== "conflict") return;
      // Alles zum Repo ist veraltet; was gerade niemand zeigt, lädt die nächste Seite neu statt es kurz alt zu zeigen
      client.removeQueries({
        type: "inactive",
        predicate: ({ queryKey }) => queryKey[1] === owner && queryKey[2] === repo,
      });
      if (!result.ok) return;
      release?.();
      // Diese Seite zeigt die Branches selbst, sie bleiben deshalb oben liegen
      if (target.newBranch) await client.invalidateQueries({ queryKey: ["refs", owner, repo] });
      if (target.newBranch)
        return navigate({
          to: "/$owner/$repo/compare/$",
          params: { owner, repo, _splat: compareSplat(branch, result.branch) },
        });
      return deleted
        ? navigate({ to: "/$owner/$repo/tree/$", params: { owner, repo, _splat: joinSplat(branch, result.dir) } })
        : navigate({ to: "/$owner/$repo/blob/$", params: { owner, repo, _splat: joinSplat(branch, result.path) } });
    },
  });
  const failure = mutation.data && !mutation.data.ok ? mutation.data.reason : null;
  const error = mutation.error
    ? mutationErrorText(mutation.error)
    : failure
      ? failureText(failure, mutation.variables)
      : null;
  return { commit: mutation.mutate, pending: mutation.isPending || mutation.data?.ok === true, error };
}
