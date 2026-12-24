import type { CollaborationPage, RepoSettings, SettingsResult } from "../lib/settings-types.ts";
import type { Viewer } from "../lib/types.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { settingsFailure, toCollaborator, toRepoSettings, toRepoTeam } from "./settings.ts";

/** Aufrufe an Forgejo für die Einstellungen eines Repos; die Server-Funktionen in src/server/fns/settings*.ts nutzen sie */

type RepoPath = { owner: string; repo: string };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Ob die Person das Repo besitzt, wie reqOwner (routers/api/v1/permissions/req_owner.go) es prüft: ihr eigenes Repo,
 * als Owner der Organisation (GET /users/{username}/orgs/{org}/permissions) oder als Administrator der Instanz.
 */
async function ownsRepo(owner: string, isOrg: boolean, viewer: Viewer): Promise<boolean> {
  if (viewer.isAdmin || same(owner, viewer.login)) return true;
  return isOrg && ownsOrg(owner, viewer);
}

/**
 * Ob die Person eine Organisation verwalten darf, wie reqOrgOwnership (routers/api/v1/api.go) es prüft: als Owner
 * der Organisation oder als Administrator der Instanz
 */
export async function ownsOrg(org: string, viewer: Viewer): Promise<boolean> {
  if (viewer.isAdmin) return true;
  const permissions = await call(() =>
    forgejo().GET("/users/{username}/orgs/{org}/permissions", {
      params: { path: { username: viewer.login, org } },
    }),
  );
  return permissions.ok && (permissions.data.is_owner ?? false);
}

/** Die Organisation hinter dem Owner, oder null bei einer Person */
async function loadOrg(owner: string) {
  const org = await call(() => forgejo().GET("/orgs/{org}", { params: { path: { org: owner } } }));
  return org.ok ? org.data : null;
}

/**
 * Das Repo mit seinen Einstellungen, nur für Admins des Repos. Forgejo zeigt die Einstellungen sonst nicht und
 * antwortet mit 404 (RequireRepoAdmin in services/context/permission.go); Verzweigt ebenso.
 */
export async function loadRepoSettings(path: RepoPath, viewer: Viewer): Promise<Result<RepoSettings>> {
  const repo = await call(() => forgejo().GET("/repos/{owner}/{repo}", { params: { path } }));
  if (!repo.ok) return repo;
  if (!repo.data.permissions?.admin) return { ok: false, error: "not_found" };
  const owner = repo.data.owner?.login ?? path.owner;
  const org = await loadOrg(owner);
  const isOwner = await ownsRepo(owner, org !== null, viewer);
  return { ok: true, data: toRepoSettings(repo.data, { ownerIsOrg: org !== null, isOwner }) };
}

/** Höchstens so viele Mitarbeitende; die Liste der API ist paginiert, Forgejo begrenzt eine Seite auf 50 */
const COLLABORATOR_LIMIT = 50;

/** Mitarbeitende mit ihrem Recht und, für Organisationen, die Teams mit Zugriff */
export async function loadCollaboration(path: RepoPath, viewer: Viewer): Promise<Result<CollaborationPage>> {
  const list = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/collaborators", { params: { path, query: { limit: COLLABORATOR_LIMIT } } }),
  );
  if (!list.ok) return list;
  const collaborators = await Promise.all(
    list.data.map(async (user) => {
      const permission = await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/collaborators/{collaborator}/permission", {
          params: { path: { ...path, collaborator: user.login ?? "" } },
        }),
      );
      return toCollaborator(user, permission.ok ? permission.data.permission : undefined);
    }),
  );
  const org = await loadOrg(path.owner);
  if (!org) return { ok: true, data: { collaborators, teams: null } };
  const [teams, orgTeams, owns] = await Promise.all([
    call(() => forgejo().GET("/repos/{owner}/{repo}/teams", { params: { path } })),
    // Die Teams der Organisation sieht nur, wer Mitglied ist (reqOrgMembership); sonst gibt es keine Vorschläge
    call(() => forgejo().GET("/orgs/{org}/teams", { params: { path: { org: path.owner }, query: { limit: 50 } } })),
    ownsRepo(path.owner, true, viewer),
  ]);
  const repoTeams = teams.ok ? teams.data.map(toRepoTeam) : [];
  const added = new Set(repoTeams.map((team) => team.name));
  const available = orgTeams.ok
    ? orgTeams.data.map((team) => team.name ?? "").filter((name) => name && !added.has(name))
    : [];
  return {
    ok: true,
    data: {
      collaborators,
      teams: { list: repoTeams, available, canChange: owns || (org.repo_admin_change_team_access ?? false) },
    },
  };
}

/**
 * Schreibender Aufruf; abgelehnte als Grund (settingsFailure), nicht als Fehler. `read` liest bei Erfolg die Antwort.
 * openapi-fetch liest Fehler als JSON, wenn sie so aussehen, auch mit parseAs "text".
 */
export async function settingsCall<T = undefined>(
  request: () => Promise<{ response: Response; data?: unknown; error?: unknown }>,
  read?: (response: Response, data: unknown) => T,
): Promise<SettingsResult<T>> {
  try {
    const { response, data, error } = await request();
    if (response.ok) return { ok: true, data: read ? read(response, data) : (undefined as T) };
    if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
    const text = typeof error === "string" ? error : JSON.stringify(error ?? "");
    return { ok: false, reason: settingsFailure(response.status, text) };
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return { ok: false, reason: "unknown" };
  }
}

/** Ob die Person in der Organisation Repos anlegen darf (als Owner oder über ein Team) */
export async function canCreateIn(org: string, viewer: Viewer): Promise<boolean> {
  const permissions = await call(() =>
    forgejo().GET("/users/{username}/orgs/{org}/permissions", {
      params: { path: { username: viewer.login, org } },
    }),
  );
  return permissions.ok && (permissions.data.can_create_repository ?? false);
}

/**
 * Ob die angemeldete Person eine ausstehende Übertragung annehmen darf (CanUserAcceptTransfer in
 * models/repo_transfer.go): an sie selbst, oder an eine Organisation, in der sie Repos anlegen darf.
 */
export async function canAnswerTransfer(recipient: string, viewer: Viewer | null): Promise<boolean> {
  if (!viewer || !recipient) return false;
  return same(recipient, viewer.login) || canCreateIn(recipient, viewer);
}
