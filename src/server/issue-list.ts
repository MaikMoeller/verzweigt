import type { IssueSort } from "../lib/issue-search.ts";
import { unwrap, unwrapPage } from "./fns/shared.ts";
import { call, forgejo } from "./forgejo/client.ts";

/** Filter der Listen von Issues und Pull Requests eines Repos, wie sie GET /repos/{owner}/{repo}/issues versteht */

export const ISSUE_LIMIT = 25;

type RepoPath = { owner: string; repo: string };

export type IssueQuery = {
  type: "issues" | "pulls";
  q: string | undefined;
  labels: string | undefined;
  milestones: string | undefined;
  created_by: string | undefined;
  assigned_by: string | undefined;
  sort: Exclude<IssueSort, ""> | undefined;
};

type IssueFilters = {
  type: "issues" | "pulls";
  q: string;
  labels: string[];
  milestone: string;
  author: string;
  assignee: string;
  sort: IssueSort;
};

/**
 * Wert für `milestones`: Forgejo trennt ihn an Kommas, sucht zuerst nach dem Namen, dann nach der ID
 * (routers/api/v1/repo/issue.go) und übergeht unbekannte. Ein Titel mit Komma geht deshalb als ID; einen
 * unbekannten meldet null, damit die Liste leer bleibt statt ungefiltert.
 */
async function milestoneFilter(path: RepoPath, title: string): Promise<string | null | undefined> {
  if (!title) return undefined;
  // Die Spezifikation nennt `id` eine Zahl; Forgejo nimmt auch den Namen (getMilestoneByIDOrName in milestone.go)
  const id = title as unknown as number;
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/milestones/{id}", { params: { path: { ...path, id } } }),
  );
  if (!result.ok) return result.error === "not_found" ? null : unwrap(result);
  // Ein rein numerischer Titel kann die ID eines anderen Meilensteins treffen (getMilestoneByIDOrName)
  if (result.data.title !== title) return title;
  return title.includes(",") ? String(result.data.id) : title;
}

/** Die Filter als Parameter der Issue-Liste; leere fallen weg */
export const toIssueQuery = (data: Omit<IssueFilters, "milestone">, milestones: string | undefined): IssueQuery => ({
  type: data.type,
  q: data.q || undefined,
  labels: data.labels.join(",") || undefined,
  milestones,
  created_by: data.author || undefined,
  assigned_by: data.assignee || undefined,
  sort: data.sort || undefined,
});

/** Eine Seite der Issue-Liste mit diesen Filtern */
export const fetchIssues = (
  path: RepoPath,
  query: Partial<IssueQuery>,
  options: { state: "open" | "closed"; page: number; limit: number },
) => call(() => forgejo().GET("/repos/{owner}/{repo}/issues", { params: { path, query: { ...query, ...options } } }));

/** Kennt Forgejo Autor und Zuständige? Bei einem unbekannten Namen antwortet die Liste mit 404 statt leer */
async function knowsPeople(path: RepoPath, { type, created_by, assigned_by }: IssueQuery): Promise<boolean> {
  if (!created_by && !assigned_by) return true;
  const first = { state: "open", page: 1, limit: 1 } as const;
  const result = await fetchIssues(path, { type, created_by, assigned_by }, first);
  if (result.ok) return true;
  if (result.error !== "not_found") unwrap(result);
  // Auch ohne Personen 404: Issues oder Pull Requests sind abgeschaltet, das meldet die Seite wie ohne Filter
  unwrap(await fetchIssues(path, { type }, first));
  return false;
}

/** Die Filter aus der URL als Parameter für Forgejo; null, wenn Meilenstein oder Person unbekannt sind: Liste leer */
export async function resolveIssueQuery(path: RepoPath, data: IssueFilters): Promise<IssueQuery | null> {
  const milestones = await milestoneFilter(path, data.milestone);
  if (milestones === null) return null;
  const query = toIssueQuery(data, milestones);
  return (await knowsPeople(path, query)) ? query : null;
}

/** Zahl offener und geschlossener Treffer für die Umschalter */
export async function countIssues(path: RepoPath, query: IssueQuery): Promise<{ open: number; closed: number }> {
  const count = (state: "open" | "closed") => fetchIssues(path, query, { state, page: 1, limit: 1 });
  const [open, closed] = await Promise.all([count("open"), count("closed")]);
  return { open: unwrapPage(open).total, closed: unwrapPage(closed).total };
}
