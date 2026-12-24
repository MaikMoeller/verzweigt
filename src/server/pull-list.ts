import type { Review } from "../lib/types.ts";
import { currentSession } from "./auth/session.ts";
import { unwrap, unwrapPage } from "./fns/shared.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { fetchIssues, type IssueQuery } from "./issue-list.ts";
import { type PullDetails, toChecks, toReview } from "./pulls.ts";

/** Lädt die Liste der Pull Requests eines Repos mit Prüfungen und Reviews je offener Zeile */

type S = components["schemas"];
type RepoPath = { owner: string; repo: string };
type PageOptions = { state: "open" | "closed"; page: number; limit: number };

/**
 * Eine Seite Pull Requests. GET …/pulls liefert mergeable, draft, head.sha und die Größe (ToAPIPullRequest in
 * services/convert/pull.go), kennt aber keine Textsuche, Labels und Meilensteine nur als ID (ListPullRequests in
 * routers/api/v1/repo/pull.go) und andere Sortierungen. Mit einem Filter oder einer Sortierung sucht deshalb die
 * Issue-Liste, und je Treffer kommt der Pull Request einzeln: höchstens so viele Abfragen wie die Seite Zeilen hat.
 */
export async function loadPulls(
  path: RepoPath,
  query: IssueQuery,
  options: PageOptions,
): Promise<{ pulls: S["PullRequest"][]; total: number }> {
  const { type: _, ...filters } = query;
  if (Object.values(filters).every((value) => value === undefined)) {
    const result = await call(() => forgejo().GET("/repos/{owner}/{repo}/pulls", { params: { path, query: options } }));
    const { data, total } = unwrapPage(result);
    // Was Forgejo nicht laden kann, steht als null in der Liste (Beschreibung von repoListPullRequests)
    return { pulls: data.filter(Boolean), total };
  }
  const { data: issues, total } = unwrapPage(await fetchIssues(path, query, options));
  const pulls = await Promise.all(
    issues.map(async (issue) =>
      unwrap(
        await call(() =>
          forgejo().GET("/repos/{owner}/{repo}/pulls/{index}", {
            params: { path: { ...path, index: issue.number ?? 0 } },
          }),
        ),
      ),
    ),
  );
  return { pulls, total };
}

/**
 * Prüfungen am Kopf-Commit und Reviews eines offenen Pull Requests. Die Liste liefert keinen Stand der Reviews
 * (`requested_reviewers` mischt Anfragen mit Zustimmungen, siehe isWaitingOn in src/lib/pull-filters.ts); eine
 * Abfrage der Reviews je Zeile ist einfacher als die Timeline und wie der Status an die Seitengröße gebunden.
 * Scheitert eine der beiden, bleibt die Zeile ohne diese Angabe statt die Seite zu verlieren.
 */
export async function loadPullDetails(
  path: RepoPath,
  pull: S["PullRequest"],
): Promise<Omit<PullDetails, "requiredApprovals">> {
  const sha = pull.head?.sha;
  const [status, reviews] = await Promise.all([
    sha
      ? call(() =>
          forgejo().GET("/repos/{owner}/{repo}/commits/{ref}/status", {
            // Den kombinierten Zustand bildet Forgejo aus den geladenen Status (GetCombinedCommitStatusByRef)
            params: { path: { ...path, ref: sha }, query: { limit: 100 } },
          }),
        )
      : null,
    // Ohne `page` liefert Forgejo alle Reviews (FindReviews in models/issues/review_list.go)
    call(() =>
      forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/reviews", {
        params: { path: { ...path, index: pull.number ?? 0 } },
      }),
    ),
  ]);
  return {
    checks: toChecks(status?.ok ? status.data : null).state,
    reviews: reviews.ok ? reviews.data.map(toReview).filter((review): review is Review => review !== null) : [],
  };
}

/**
 * Die angemeldete Person und ihre Teams für „wartet auf mich“; die Teams nur, wenn eine Zeile ein Team anfragt (eine
 * Abfrage je Seite, GET /user/teams).
 */
export async function loadViewer(pulls: S["PullRequest"][]): Promise<{ login: string; teams: number[] } | null> {
  const session = await currentSession();
  if (!session) return null;
  if (!pulls.some((pull) => (pull.requested_reviewers_teams ?? []).length > 0))
    return { login: session.viewer.login, teams: [] };
  const teams = await call(() => forgejo().GET("/user/teams", { params: { query: { limit: 50 } } }));
  return { login: session.viewer.login, teams: teams.ok ? teams.data.map((team) => team.id ?? 0) : [] };
}

/**
 * Pflicht-Zustimmungen je Ziel-Branch der offenen Pull Requests, eine Abfrage je Branch (meist eine je Seite). GET
 * …/branches/{branch} liefert `required_approvals` jeder Person mit Leserecht (ToBranch in services/convert/convert.go),
 * 0 ohne Branch-Schutz; `/branch_protections` stünde nur Admins offen (reqAdmin in routers/api/v1/api.go). Scheitert
 * die Abfrage, gilt eine Zustimmung als nötig, damit nichts ungeprüft „bereit“ heißt.
 */
export async function loadRequiredApprovals(path: RepoPath, pulls: S["PullRequest"][]): Promise<Map<string, number>> {
  const branches = [...new Set(pulls.filter((pull) => pull.state === "open").map((pull) => pull.base?.ref ?? ""))];
  const entries = await Promise.all(
    branches.map(async (branch): Promise<[string, number]> => {
      const result = await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/branches/{branch}", { params: { path: { ...path, branch } } }),
      );
      return [branch, result.ok ? (result.data.required_approvals ?? 0) : 1];
    }),
  );
  return new Map(entries);
}
