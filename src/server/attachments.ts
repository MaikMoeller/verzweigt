import { hasDotSegment } from "../lib/paths.ts";
import type { AssetFailure, ReleaseDetail, UploadResult } from "../lib/release-types.ts";
import { currentSession } from "./auth/session.ts";
import { config } from "./config.ts";
import { copyLength } from "./content-length.ts";
import { authHeaders, call, forgejo, isSignedIn } from "./forgejo/client.ts";
import { contentDisposition, rawCacheControl, rawContentType } from "./raw.ts";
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
 * Anhänge laden und hochladen, über Verzweigt, damit der Browser nie selbst bei Forgejo lädt (wie Rohdateien in
 * src/server/raw.ts und Artefakte in src/server/artifacts.ts): hier das Gemeinsame und die Anhänge von Issues und
 * Kommentaren, die von Releases in src/server/release-assets.ts. Rechte prüft Forgejo mit dem Token der Person.
 */

/** Zeit bis zu den Headern der Antwort; danach darf der Download so lange dauern, wie er braucht */
const HEADERS_TIMEOUT_MS = 15_000;

/** Mindestens so schnell muss ein Upload sein (250 KB/s), sonst bricht Verzweigt ihn ab */
const MIN_UPLOAD_BYTES_PER_MS = 250;

export const text = (code: number, body: string) =>
  new Response(body, { status: code, headers: { "content-type": "text/plain" } });

export const failure = (error: string) =>
  error === "not_found"
    ? text(404, "Not found")
    : error === "forbidden"
      ? text(403, "Forbidden")
      : text(502, "Bad gateway");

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
 * (`within` ist das Repo) oder /attachments/{uuid} im Web-UI, das dort auch Tokens annimmt (registerMixedRoutes und buildMixedAuthGroup in routers/web/web.go) und
 * Rechte und Entwürfe wie die API prüft (ServeAttachment in routers/web/repo/attachment.go). Mit Objektspeicher und
 * SERVE_DIRECT leitet Forgejo auf eine signierte Adresse um; der folgt Verzweigt ohne Token.
 */
export async function fetchAttachment(uuid: string, within = ""): Promise<Response | null> {
  const base = config().FORGEJO_URL;
  try {
    const response = await fetchHeaders(`${base}${within}/attachments/${uuid}`, {
      headers: { ...(await authHeaders()), "accept-encoding": "identity" },
      redirect: "manual",
    });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    const target = new URL(location, base);
    if (target.protocol !== "https:" && target.protocol !== "http:") return null;
    // Mit REQUIRE_SIGNIN_VIEW schickt Forgejo Unangemeldete zur Anmeldung; die Seite ist kein Anhang
    if (target.pathname.endsWith("/user/login")) return new Response(null, { status: 404 });
    return await fetchHeaders(target.href, { redirect: "error" });
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return null;
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Bytes eines Headers sind Latin-1; Forgejo sendet UTF-8 roh, wenn es selbst keinen Ersatz bildet */
function headerText(value: string): string {
  if ([...value].some((char) => char > "\u00ff")) return value;
  const decoded = Buffer.from(value, "latin1").toString("utf8");
  return decoded.includes("\ufffd") ? value : decoded;
}

/**
 * Name der Datei aus Content-Disposition: Forgejo sendet `filename*=UTF-8''…`, ein Objektspeicher mit SERVE_DIRECT nur
 * `filename="…"`
 */
export function dispositionName(header: string | null): string {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header ?? "")?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return "download";
    }
  }
  const quoted = /filename="((?:[^"\\]|\\.)*)"/i.exec(header ?? "")?.[1];
  return quoted ? headerText(quoted.replace(/\\(.)/g, "$1")) : "download";
}

/** Bilder erscheinen im Text, alles andere ist ein Download und nie eine Seite von Verzweigt */
export function attachmentHeaders(name: string, signedIn: boolean): Headers {
  const type = rawContentType(name, true);
  const image = type.startsWith("image/");
  return new Headers({
    "content-type": image ? type : "application/octet-stream",
    "content-disposition": contentDisposition(name, !image),
    "content-security-policy": RAW_CSP,
    "x-content-type-options": "nosniff",
    "cache-control": rawCacheControl(false, signedIn),
    vary: "Cookie",
  });
}

/** GET /attachments/:uuid: Anhang eines Issues oder Kommentars; rewriteForgejoLink schreibt Links im Text darauf um */
export async function serveAttachment(uuid: string): Promise<Response> {
  if (!UUID.test(uuid)) return text(404, "Not found");
  const upstream = await fetchAttachment(uuid);
  if (!upstream) return text(502, "Bad gateway");
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return failure(upstream.status === 404 ? "not_found" : upstream.status === 403 ? "forbidden" : "unavailable");
  }
  const headers = attachmentHeaders(dispositionName(upstream.headers.get("content-disposition")), await isSignedIn());
  copyLength(upstream.headers, headers);
  return new Response(upstream.body, { status: 200, headers });
}

export const refuse = (reason: AssetFailure): UploadResult => ({ ok: false, reason });

/**
 * Streamt die Datei einer Anfrage (`?name=…`, die Datei als Körper, kein Formular) als multipart an `path` der API
 * (…/assets). Schreibende Anfragen fremder Seiten lehnt src/server.ts vorher ab (isForeignWrite). Ohne
 * Content-Length und über der Grenze (uploadLimit) sieht Forgejo nichts davon.
 */
export async function forwardUpload(request: Request, path: string): Promise<UploadResult> {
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
    const response = await fetch(`${config().FORGEJO_URL}/api/v1${path}?name=${encodeURIComponent(name)}`, {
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
    } as RequestInit);
    const answer = await response.text();
    if (response.ok) return { ok: true, uuid: uuidOf(answer) };
    if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
    return refuse(assetFailure(response.status, answer));
  } catch (error) {
    console.error("Upload to Forgejo failed:", error instanceof Error ? error.message : error);
    return refuse("unknown");
  }
}

/** Die UUID des neuen Anhangs aus der Antwort der API; leer, wenn sie keine nennt */
export function uuidOf(answer: string): string {
  try {
    const { uuid } = JSON.parse(answer) as { uuid?: unknown };
    return typeof uuid === "string" && UUID.test(uuid) ? uuid : "";
  } catch {
    return "";
  }
}

export const uploadAnswer = (result: UploadResult) =>
  Response.json(result, { status: result.ok ? 201 : ASSET_FAILURE_STATUS[result.reason] });

/** POST /:owner/:repo/issues/:number/upload?name=…: Datei an ein Issue oder einen Pull Request hängen */
export async function uploadIssueAttachment(
  request: Request,
  owner: string,
  repo: string,
  number: string,
): Promise<Response> {
  const index = numericId(number);
  if (index === null || hasDotSegment(`${owner}/${repo}`)) return uploadAnswer(refuse("not_found"));
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${index}/assets`;
  return uploadAnswer(await forwardUpload(request, path));
}
