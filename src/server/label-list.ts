import type { LabelScope, ManagedLabel } from "../lib/labels.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { labelsBase, toManagedLabel } from "./labels.ts";

/** Forgejo gibt höchstens 50 je Seite heraus (MAX_RESPONSE_ITEMS); mehr als 10 Seiten zeigt Verzweigt nicht */
const PAGE = 50;
const MAX_PAGES = 10;

/** Alle Labels eines Repos oder einer Organisation, Seite für Seite, archivierte eingeschlossen */
export async function loadLabels(scope: LabelScope, page = 1, seen = 0): Promise<Result<ManagedLabel[]>> {
  const result = await call(() =>
    forgejo().GET(labelsBase(scope) as "/orgs/{org}/labels", {
      params: { path: { org: "" }, query: { page, limit: PAGE } },
    }),
  );
  if (!result.ok) return result;
  const labels = result.data.map(toManagedLabel);
  const count = seen + labels.length;
  if (labels.length === 0 || count >= (result.total ?? 0) || page >= MAX_PAGES) return { ok: true, data: labels };
  const rest = await loadLabels(scope, page + 1, count);
  return rest.ok ? { ok: true, data: [...labels, ...rest.data] } : rest;
}

/** Gehört das Repo einer Person, antwortet Forgejo für die Organisation mit 404 und es bleiben die Labels des Repos */
export async function loadRepoAndOrgLabels(owner: string, repo: string): Promise<ManagedLabel[]> {
  const lists = await Promise.all([loadLabels({ kind: "repo", owner, repo }), loadLabels({ kind: "org", org: owner })]);
  return lists.flatMap((list) => (list.ok ? list.data : []));
}
