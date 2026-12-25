import type { ForkFailure, ForkSync, SyncFailure } from "../lib/fork-types.ts";
import { call, forgejo, TIMEOUT_MS } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { messageOf } from "./merge.ts";

/** Forks anlegen und mit der Quelle abgleichen: Antworten von Forgejo als eigene Gründe, Stand und mögliche Ziele */

type RepoPath = { owner: string; repo: string };

/**
 * Für POST-Aufrufe: folgt keiner Weiterleitung. Unter dem alten Namen eines umbenannten Repos antwortet Forgejo mit
 * einer (RedirectToRepo in services/context/repo.go); fetch macht daraus ein GET, das gelingt, ohne etwas zu ändern.
 */
export const postOnce =
  (timeoutMs = TIMEOUT_MS) =>
  (request: Request) =>
    fetch(request, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });

const isRedirect = (status: number) => status >= 300 && status < 400;

/**
 * Grund eines abgelehnten Forks, nach CreateFork in routers/api/v1/repo/fork.go: 409 mit drei verschiedenen Texten
 * (ErrForkAlreadyExist in services/repository/fork.go, ErrReachLimitOfRepo und ErrRepoAlreadyExist in
 * models/repo/update.go), 403 ohne Recht, in der Organisation Repos anzulegen (CheckForkDestination in
 * routers/api/v1/permissions), 413 bei erschöpfter Quota, 404 und 422, wenn es Quelle oder Organisation nicht gibt,
 * Weiterleitung nach dem Umbenennen (postOnce).
 */
export function forkFailure(status: number, body: string): ForkFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 409) {
    if (text.includes("already forked")) return "already_forked";
    return text.includes("maximum limit") ? "limit_reached" : "name_taken";
  }
  if (status === 413) return "quota";
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404 || status === 422 || isRedirect(status)) return "not_found";
  return "unknown";
}

/**
 * Grund eines abgelehnten Abgleichs, nach syncForkBranch in routers/api/v1/repo/sync_fork.go: 400, wenn der Branch
 * eigene Commits hat oder schon gleich ist, 423 für archivierte Repos, 403 ohne Schreibrecht. Lehnt Git den Push ab
 * (geschützter Branch), kommt 500 ohne Grund.
 */
export function syncFailure(status: number): SyncFailure {
  if (status === 400) return "not_possible";
  if (status === 423) return "archived";
  if (status === 401 || status === 403) return "forbidden";
  return status === 404 || isRedirect(status) ? "not_found" : "unknown";
}

/** Ob der Branch Regeln hat, nach denen die Person nicht pushen darf; Forgejo gliche ihn dann nicht ab */
async function isProtected(path: RepoPath, branch: string): Promise<boolean> {
  const found = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/branches/{branch}", { params: { path: { ...path, branch } } }),
  );
  return found.ok && found.data.user_can_push === false;
}

/**
 * Stand des Standard-Branches gegenüber dem gleichnamigen der Quelle (GetSyncForkInfo in
 * services/repository/sync_fork.go), oder null, wenn Forgejo nichts dazu sagt. `allowed` heißt: die
 * Quelle enthält die Spitze des Forks, ein Fast-forward geht. Hat der Fork eigene Commits, meldet Forgejo nur
 * `allowed: false` und 0 Commits Rückstand, auch wenn die Quelle weiter ist. Ob das so ist, zeigen die Commits von
 * ihrer Spitze aus ohne die des Branches (GetAllCommits in routers/api/v1/repo/commits.go): Kennt der Fork die Spitze
 * gar nicht (404) oder nur aus einem anderen Branch, fehlt dem Branch etwas.
 */
export async function loadForkSync(path: RepoPath, branch: string): Promise<ForkSync | null> {
  const info = await call(() => forgejo().GET("/repos/{owner}/{repo}/sync_fork", { params: { path } }));
  if (!info.ok) return null;
  const { allowed, base_commit: source, fork_commit: own, commits_behind: behind = 0 } = info.data;
  if (allowed) return { state: (await isProtected(path, branch)) ? "protected" : "behind", behind };
  if (!source || !own) return null;
  if (source === own) return { state: "current" };
  const missing = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/commits", {
      params: { path, query: { sha: source, not: own, limit: 1, stat: false, verification: false, files: false } },
    }),
  );
  if (missing.ok) return { state: missing.data.length > 0 ? "diverged" : "current" };
  return missing.error === "not_found" ? { state: "diverged" } : null;
}

/** Forgejo begrenzt eine Seite auf MAX_RESPONSE_ITEMS (Standard 50) */
const ORG_LIMIT = 50;

/**
 * Wohin `login` ein Repo von `owner` forken kann, wie updateForkRepositoryInContext in routers/web/repo/pull.go: in
 * den eigenen Account und in Organisationen, in denen die Person Repos anlegen darf, aber nicht zum Owner der Quelle.
 * Wo es schon einen Fork gibt, sagt erst die Antwort beim Anlegen.
 */
export async function loadForkTargets(owner: string, login: string): Promise<Result<string[]>> {
  const orgs = await call(() => forgejo().GET("/user/orgs", { params: { query: { limit: ORG_LIMIT } } }));
  if (!orgs.ok) return orgs;
  const names = orgs.data.map((org) => org.name ?? "").filter(Boolean);
  const allowed = await Promise.all(
    names.map(async (org) => {
      const permissions = await call(() =>
        forgejo().GET("/users/{username}/orgs/{org}/permissions", { params: { path: { username: login, org } } }),
      );
      return permissions.ok && (permissions.data.can_create_repository ?? false);
    }),
  );
  const targets = [login, ...names.filter((_, index) => allowed[index])];
  return { ok: true, data: targets.filter((target) => target.toLowerCase() !== owner.toLowerCase()) };
}
