import { hasDotSegment } from "../lib/paths.ts";
import { copyLength } from "./content-length.ts";
import { call, fetchDownload, forgejo, isSignedIn } from "./forgejo/client.ts";
import { contentDisposition, rawCacheControl } from "./raw.ts";
import { RAW_CSP } from "./security.ts";

/**
 * Artefakte von Forgejo Actions über Verzweigt laden, damit der Browser nie selbst bei Forgejo lädt (wie Rohdateien in
 * src/server/raw.ts). Forgejo prüft mit dem Token der angemeldeten Person, ob sie das Repo und Actions lesen darf
 * (reqRepoReader(unit.TypeActions) in routers/api/v1/api.go); die ID gehört nur im eigenen Repo zu einem Artefakt
 * (GetAggregatedArtifactByID in models/actions/artifact.go).
 */

/** Eine ID aus der URL: nur Ziffern, nichts, was einen Pfad bilden könnte */
export function artifactId(value: string): number | null {
  if (!/^[1-9]\d{0,15}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/** Dateiname wie in Forgejo: Name des Artefakts mit .zip (ServeArtifact in services/actions/download.go) */
export const artifactFileName = (name: string): string => `${name.replaceAll("/", "_") || "artifact"}.zip`;

const status = (code: number, text: string) =>
  new Response(text, { status: code, headers: { "content-type": "text/plain" } });

const failure = (error: string) =>
  error === "not_found"
    ? status(404, "Not found")
    : error === "forbidden"
      ? status(403, "Forbidden")
      : status(502, "Bad gateway");

/**
 * GET /:owner/:repo/actions/artifacts/:id: das ZIP gestreamt, als Anhang. Abgelaufene oder noch nicht fertig
 * hochgeladene Artefakte beantwortet Forgejo mit 404 (DownloadActionArtifact in routers/api/v1/repo/action.go).
 */
export async function serveArtifact(owner: string, repo: string, value: string): Promise<Response> {
  const id = artifactId(value);
  // „..“ als Owner oder Repo würde fetch aus /repos/{owner}/{repo}/… herausführen
  if (id === null || hasDotSegment(`${owner}/${repo}`)) return status(404, "Not found");
  const meta = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/actions/artifacts/{artifact_id}", {
      params: { path: { owner, repo, artifact_id: id } },
    }),
  );
  if (!meta.ok) return failure(meta.error);
  if (meta.data.expired) return status(404, "Not found");
  const upstream = await fetchDownload(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/artifacts/${id}/zip`,
  );
  if (!upstream.ok) return failure(upstream.error);
  const headers = new Headers({
    "content-type": "application/zip",
    "content-disposition": contentDisposition(artifactFileName(meta.data.name ?? ""), true),
    "content-security-policy": RAW_CSP,
    "x-content-type-options": "nosniff",
    // Ein Artefakt lässt sich löschen; nicht lange zwischenspeichern
    "cache-control": rawCacheControl(false, await isSignedIn()),
    vary: "Cookie",
  });
  copyLength(upstream.data.headers, headers);
  return new Response(upstream.data.body, { status: 200, headers });
}
