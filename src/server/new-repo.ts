import type { NewRepoFailure, NewRepoInput, RepoOwner } from "../lib/new-repo.ts";
import type { Viewer } from "../lib/types.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { loadOrgs } from "./inbox.ts";
import { messageOf } from "./merge.ts";
import { canCreateIn } from "./settings-calls.ts";

type S = components["schemas"];

/**
 * Grund, aus dem Forgejo ein Repo nicht anlegt, gemessen an 17.0.5: 409 für einen vergebenen Namen, 422 für einen
 * ungültigen oder reservierten (`..`, `*.git`), 403 ohne das Recht in der Organisation, 422 mit „limit“ beim Import
 * über der erlaubten Zahl. Dieselbe Grenze ergibt beim Anlegen 500 ohne Meldung, das bleibt „unknown“.
 */
export function newRepoFailure(status: number, body: string): NewRepoFailure {
  if (status === 409) return "name_taken";
  if (status === 401 || status === 403 || status === 404) return "forbidden";
  if (messageOf(body).toLowerCase().includes("limit")) return "limit";
  return status === 422 ? "name_invalid" : "unknown";
}

/** Felder für Forgejo; ohne ersten Commit nimmt es Lizenz und .gitignore an, legt aber nichts davon ab */
export function toCreateRepoOption(input: NewRepoInput): S["CreateRepoOption"] {
  const base = { name: input.name, description: input.description, private: input.private };
  if (!input.init) return base;
  return {
    ...base,
    auto_init: true,
    readme: "Default",
    license: input.license || undefined,
    gitignores: input.gitignore || undefined,
  };
}

/** Die Person zuerst, dann ihre Organisationen, in denen sie Repos anlegen darf */
export async function loadRepoOwners(viewer: Viewer): Promise<RepoOwner[]> {
  const orgs = await loadOrgs();
  const allowed = await Promise.all(orgs.map((org) => canCreateIn(org, viewer)));
  return [
    { login: viewer.login, isOrg: false },
    ...orgs.filter((_, index) => allowed[index]).map((login) => ({ login, isOrg: true })),
  ];
}

/** Ob die Instanz den Import erlaubt; im Zweifel ja, Forgejo lehnt sonst selbst ab */
export async function loadCanImport(): Promise<boolean> {
  const settings = await call(() => forgejo().GET("/settings/repository"));
  return !(settings.ok && settings.data.migrations_disabled);
}

/** Namen der Vorlagen; scheitert die Abfrage, bleibt die Auswahl leer, das Repo lässt sich trotzdem anlegen */
export async function loadRepoTemplates(): Promise<{ licenses: string[]; gitignores: string[] }> {
  const [licenses, gitignores] = await Promise.all([
    call(() => forgejo().GET("/licenses")),
    call(() => forgejo().GET("/gitignore/templates")),
  ]);
  return {
    licenses: licenses.ok ? licenses.data.map((license) => license.name ?? "").filter(Boolean) : [],
    gitignores: gitignores.ok ? gitignores.data : [],
  };
}
