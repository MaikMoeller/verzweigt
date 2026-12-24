import { hasDotSegment } from "../lib/paths.ts";
import type { AssetFailure, AssetResult, ReleaseDetail } from "../lib/release-types.ts";
import { currentSession } from "./auth/session.ts";
import { config } from "./config.ts";
import { copyLength } from "./content-length.ts";
import { authHeaders, call, forgejo, isSignedIn } from "./forgejo/client.ts";
import { contentDisposition, rawCacheControl } from "./raw.ts";
import {
  ASSET_FAILURE_STATUS,
  assetFailure,
  assetName,
  multipartStream,
  numericId,
  uploadLimit,
  uploadSize,
} from "./releases.ts";
import { RAW_CSP } from "./security.ts";

/**
 * Anhänge von Releases laden und hochladen, über Verzweigt, damit der Browser nie selbst bei Forgejo lädt (wie
 * Rohdateien in src/server/raw.ts und Artefakte in src/server/artifacts.ts). Forgejo prüft mit dem Token der
 * angemeldeten Person Lese- und Schreibrecht auf Releases, auch für Entwürfe (checkReleaseAccess in
 * routers/api/v1/repo/release_attachment.go).
 */

/** Zeit bis zu den Headern der Antwort; danach darf der Download so lange dauern, wie er braucht */
const HEADERS_TIMEOUT_MS = 15_000;

/** Mindestens so schnell muss ein Upload sein (250 KB/s), sonst bricht Verzweigt ihn ab */
const MIN_UPLOAD_BYTES_PER_MS = 250;

const text = (code: number, body: string) =>
  new Response(body, { status: code, headers: { "content-type": "text/plain" } });

const failure = (error: string) =>
  error === "not_found"
    ? text(404, "Not found")
    : error === "forbidden"
      ? text(403, "Forbidden")
      : text(502, "Bad gateway");

const repoApi = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

/** Ob Anhänge eingeschaltet sind und wie groß einer sein darf (GET /settings/attachment, öffentlich) */
export async function loadUploadSettings(): Promise<ReleaseDetail["uploads"] | null> {
  const result = await call(() => forgejo().GET("/settings/attachment"));
  if (!result.ok) return null;
  return { enabled: result.data.enabled ?? false, maxBytes: uploadLimit(result.data.max_size) };
}

/** fetch mit einer Frist nur bis zu den Headern; der Körper selbst läuft danach ohne Frist weiter */
async function fetchHeaders(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEADERS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Die Datei eines Anhangs. Die API liefert nur die Angaben; die Datei liegt unter /{owner}/{repo}/attachments/{uuid}
 * im Web-UI, das dort auch Tokens annimmt (registerMixedRoutes und buildMixedAuthGroup in routers/web/web.go) und
 * Rechte und Entwürfe wie die API prüft (ServeAttachment in routers/web/repo/attachment.go). Mit Objektspeicher und
 * SERVE_DIRECT leitet Forgejo auf eine signierte Adresse um; der folgt Verzweigt ohne Token.
 */
async function fetchAttachment(owner: string, repo: string, uuid: string): Promise<Response | null> {
  const base = config().FORGEJO_URL;
  try {
    const response = await fetchHeaders(
      `${base}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/attachments/${uuid}`,
      { headers: { ...(await authHeaders()), "accept-encoding": "identity" }, redirect: "manual" },
    );
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    const target = new URL(location, base);
    if (target.protocol !== "https:" && target.protocol !== "http:") return null;
    return await fetchHeaders(target.href, { redirect: "error" });
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return null;
  }
}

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
  const upstream = await fetchAttachment(owner, repo, uuid);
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

const answer = (result: AssetResult) =>
  Response.json(result, { status: result.ok ? 201 : ASSET_FAILURE_STATUS[result.reason] });

const refuse = (reason: AssetFailure) => answer({ ok: false, reason });

/**
 * POST /:owner/:repo/releases/:release/upload?name=…: die Datei als Körper der Anfrage (kein Formular), gestreamt
 * als multipart an Forgejo (POST …/releases/{id}/assets). Schreibende Anfragen fremder Seiten lehnt src/server.ts
 * vorher ab (isForeignWrite). Ohne Content-Length 411, über der Grenze (uploadLimit) 413, bevor Forgejo etwas sieht.
 */
export async function uploadReleaseAsset(
  request: Request,
  owner: string,
  repo: string,
  release: string,
): Promise<Response> {
  const releaseId = numericId(release);
  if (releaseId === null || hasDotSegment(`${owner}/${repo}`)) return refuse("not_found");
  if (!(await currentSession())) return refuse("forbidden");
  const name = assetName(new URL(request.url).searchParams.get("name"));
  if (name === null) return refuse("name_invalid");
  const settings = await loadUploadSettings();
  if (!settings) return refuse("unknown");
  if (!settings.enabled) return refuse("disabled");
  const size = uploadSize(request.headers.get("content-length"), settings.maxBytes);
  if (!size.ok) return refuse(size.reason);
  if (!request.body) return refuse("length_required");
  const boundary = `verzweigt-${crypto.randomUUID()}`;
  const { body, length } = multipartStream(request.body, size.size, boundary);
  try {
    const response = await fetch(
      `${config().FORGEJO_URL}/api/v1${repoApi(owner, repo)}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
      {
        method: "POST",
        headers: {
          ...(await authHeaders()),
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "content-length": String(length),
        },
        body,
        // Node verlangt das für einen Körper als Strom
        duplex: "half",
        signal: AbortSignal.timeout(HEADERS_TIMEOUT_MS + size.size / MIN_UPLOAD_BYTES_PER_MS),
      } as RequestInit,
    );
    if (response.ok) {
      await response.body?.cancel();
      return answer({ ok: true });
    }
    if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
    return refuse(assetFailure(response.status, await response.text()));
  } catch (error) {
    console.error("Upload to Forgejo failed:", error instanceof Error ? error.message : error);
    return refuse("unknown");
  }
}
