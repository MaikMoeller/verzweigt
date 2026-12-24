import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";

export type IssueKey = { owner: string; repo: string; number: number };

/** Listen, die ein neues oder geändertes Issue zeigen: im Repo, über alle Repos, Meilensteine und der Repo-Kopf */
export function invalidateIssueLists(client: QueryClient, owner: string, repo: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ["issues", owner, repo] }),
    client.invalidateQueries({ queryKey: ["pull-list", owner, repo] }),
    client.invalidateQueries({ queryKey: ["milestones", owner, repo] }),
    client.invalidateQueries({ queryKey: ["my-issues"] }),
    client.invalidateQueries({ queryKey: ["repo", owner, repo] }),
  ]);
}

/**
 * Schreibvorgang an einem Issue oder Pull Request; danach lädt die Seite das Issue und die Listen neu, statt den Stand im Browser
 * nachzubauen.
 */
export function useIssueAction<T, R = unknown>({ owner, repo }: IssueKey, action: (variables: T) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    // Nicht nach einem Fehler: Ist inzwischen gesperrt oder archiviert, verschwände das Formular samt Text und Meldung
    onSuccess: () =>
      Promise.all([
        // Alle, auch in anderen Repos: Titel und Zustand stehen als Abhängigkeit auch auf anderen Seiten
        client.invalidateQueries({ queryKey: ["issue"] }),
        client.invalidateQueries({ queryKey: ["pull"] }),
        invalidateIssueLists(client, owner, repo),
      ]),
  });
}
