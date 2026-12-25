import { groupFlags, type InboxGroup } from "../lib/inbox.ts";
import type { PullSummary } from "../lib/pull-list-types.ts";
import { unwrap, unwrapPage } from "./fns/shared.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { repoOf } from "./issues.ts";
import { loadPullDetails, loadRequiredApprovals, loadViewer } from "./pull-list.ts";
import { toPullRef, toPullSummary } from "./pulls.ts";

/** Lädt die Inbox: offene Pull Requests aller Repos aus der Suche, je Zeile mit demselben Stand wie die Repo-Liste */

type S = components["schemas"];
type RepoPath = { owner: string; repo: string };
type Found = { path: RepoPath; pull: S["PullRequest"] };

export type InboxQuery = { group: InboxGroup; owner: string; page: number; limit: number };

/**
 * Eine Seite der Suche über alle Repos, zuletzt geänderte zuerst. Einen unbekannten `owner` beantwortet Forgejo mit
 * 400 (SearchIssues in routers/api/v1/repo/issue.go), das hier als „nicht erreichbar“ ankäme; ob es ihn gibt, klärt
 * deshalb erst nach einem Fehler GET /users/{username}, der Organisationen mit findet.
 */
async function search(query: InboxQuery): Promise<{ data: S["Issue"][]; total: number }> {
  const result = await call(() =>
    forgejo().GET("/repos/issues/search", {
      params: {
        query: {
          type: "pulls",
          state: "open",
          sort: "recentupdate",
          owner: query.owner || undefined,
          ...groupFlags(query.group),
          page: query.page,
          limit: query.limit,
        },
      },
    }),
  );
  if (!result.ok && query.owner) {
    const owner = await call(() => forgejo().GET("/users/{username}", { params: { path: { username: query.owner } } }));
    if (!owner.ok) unwrap(owner);
  }
  return unwrapPage(result);
}

/** Je Treffer der Pull Request selbst (mergeable, Kopf-Commit, Größe); was nicht mehr lädt, fällt heraus */
async function loadFound(issues: S["Issue"][]): Promise<Found[]> {
  const found = await Promise.all(
    issues.map(async (issue): Promise<Found | null> => {
      const path = repoOf(issue);
      const result = await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/pulls/{index}", {
          params: { path: { ...path, index: issue.number ?? 0 } },
        }),
      );
      return result.ok ? { path, pull: result.data } : null;
    }),
  );
  return found.filter((item): item is Found => item !== null);
}

const repoKey = (path: RepoPath) => `${path.owner}/${path.repo}`;

/** Pflicht-Zustimmungen je Repo und Ziel-Branch, eine Abfrage je Branch wie in der Repo-Liste */
async function requiredByRepo(found: Found[]): Promise<Map<string, Map<string, number>>> {
  const repos = new Map<string, { path: RepoPath; pulls: S["PullRequest"][] }>();
  for (const { path, pull } of found) {
    const entry = repos.get(repoKey(path)) ?? { path, pulls: [] };
    entry.pulls.push(pull);
    repos.set(repoKey(path), entry);
  }
  const entries = await Promise.all(
    [...repos].map(
      async ([key, entry]) => [key, await loadRequiredApprovals(entry.path, entry.pulls.map(toPullRef))] as const,
    ),
  );
  return new Map(entries);
}

/**
 * Die Inbox einer Seite: die Suche, dann je Treffer der Pull Request, sein Status und seine Reviews (drei Abfragen je
 * Zeile), je Repo und Ziel-Branch die Pflicht-Zustimmungen und einmal die Person mit ihren Teams. Alles offen, denn
 * die Suche fragt nur offene ab; nichts wird gespeichert.
 */
export async function loadInbox(query: InboxQuery): Promise<{ items: PullSummary[]; total: number }> {
  const { data: issues, total } = await search(query);
  const found = await loadFound(issues);
  const refs = found.map((item) => toPullRef(item.pull));
  const [details, viewer, required] = await Promise.all([
    Promise.all(found.map((item) => loadPullDetails(item.path, toPullRef(item.pull)))),
    loadViewer(refs),
    requiredByRepo(found),
  ]);
  const items = found.map(({ path, pull }, index) => {
    const requiredApprovals = required.get(repoKey(path))?.get(pull.base?.ref ?? "") ?? 1;
    const loaded = details[index] ?? { checks: "" as const, reviews: [] };
    return toPullSummary(path, pull, { ...loaded, requiredApprovals }, viewer);
  });
  return { items, total };
}

/** Die Organisationen der angemeldeten Person für die Auswahl des Besitzers; scheitert die Abfrage, keine */
export async function loadOrgs(): Promise<string[]> {
  const result = await call(() => forgejo().GET("/user/orgs", { params: { query: { limit: 50 } } }));
  return result.ok ? result.data.map((org) => org.username ?? org.name ?? "").filter(Boolean) : [];
}
