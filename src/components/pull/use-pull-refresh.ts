import { useQueryClient } from "@tanstack/react-query";
import { invalidateIssueLists } from "../issue/use-issue-action.ts";

/** Lädt nach einem Merge, Auto-Merge oder Aktualisieren die Seite, ihre Dateien und die Listen neu */
export function usePullRefresh(owner: string, repo: string, number: number) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      // Alle: Was dieser Pull Request blockiert hat, lässt sich danach mergen oder schließen
      client.invalidateQueries({ queryKey: ["pull"] }),
      client.invalidateQueries({ queryKey: ["issue"] }),
      client.invalidateQueries({ queryKey: ["pull-files", owner, repo, number] }),
      invalidateIssueLists(client, owner, repo),
    ]);
}
