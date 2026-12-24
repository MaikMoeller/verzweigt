import { hasDotSegment } from "../lib/paths.ts";
import { failure, fetchAttachment, forwardUpload, refuse, text, uploadAnswer } from "./attachments.ts";
import { copyLength } from "./content-length.ts";
import { call, forgejo, isSignedIn } from "./forgejo/client.ts";
import { contentDisposition, rawCacheControl } from "./raw.ts";
import { numericId } from "./releases.ts";
import { RAW_CSP } from "./security.ts";

/**
 * Anhänge von Releases laden und hochladen (Gemeinsames in src/server/attachments.ts). Forgejo prüft mit dem Token der
 * angemeldeten Person Lese- und Schreibrecht auf Releases, auch für Entwürfe (checkReleaseAccess in
 * routers/api/v1/repo/release_attachment.go).
 */

/** GET /:owner/:repo/releases/:release/assets/:asset: die Datei gestreamt, als Anhang; Forgejo zählt den Download */
export async function serveReleaseAsset(
  owner: string,
  repo: string,
  release: string,
  asset: string,
): Promise<Response> {
  const releaseId = numericId(release);
  const assetId = numericId(asset);
  // „..“ als Owner oder Repo würde fetch aus /{owner}/{repo}/… herausführen
  if (releaseId === null || assetId === null || hasDotSegment(`${owner}/${repo}`)) return text(404, "Not found");
  const meta = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/releases/{id}/assets/{attachment_id}", {
      params: { path: { owner, repo, id: releaseId, attachment_id: assetId } },
    }),
  );
  if (!meta.ok) return failure(meta.error);
  const uuid = meta.data.uuid ?? "";
  // Externe Anhänge verlinkt die Seite direkt; die UUID kommt in einen Pfad, also nur ihre Zeichen
  if (meta.data.type === "external" || !/^[0-9a-f-]{36}$/.test(uuid)) return text(404, "Not found");
  const upstream = await fetchAttachment(uuid, `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  if (!upstream) return text(502, "Bad gateway");
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return failure(upstream.status === 404 ? "not_found" : upstream.status === 403 ? "forbidden" : "unavailable");
  }
  const headers = new Headers({
    // Nie den Typ von Forgejo: ein Anhang ist immer ein Download, nie eine Seite von Verzweigt
    "content-type": "application/octet-stream",
    "content-disposition": contentDisposition(meta.data.name || "download", true),
    "content-security-policy": RAW_CSP,
    "x-content-type-options": "nosniff",
    // Ein Anhang lässt sich umbenennen und löschen; nicht lange zwischenspeichern
    "cache-control": rawCacheControl(false, await isSignedIn()),
    vary: "Cookie",
  });
  copyLength(upstream.headers, headers);
  return new Response(upstream.body, { status: 200, headers });
}

/** POST /:owner/:repo/releases/:release/upload?name=…: Datei an ein Release hängen (POST …/releases/{id}/assets) */
export async function uploadReleaseAsset(
  request: Request,
  owner: string,
  repo: string,
  release: string,
): Promise<Response> {
  const releaseId = numericId(release);
  if (releaseId === null || hasDotSegment(`${owner}/${repo}`)) return uploadAnswer(refuse("not_found"));
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/${releaseId}/assets`;
  return uploadAnswer(await forwardUpload(request, path));
}
