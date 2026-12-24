import type { AssetFailure, ReleaseDetail, ReleaseFailure } from "../lib/release-types.ts";
import { releaseAssetPath } from "../lib/release-types.ts";
import type { Release, ReleaseAsset } from "../lib/types.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { messageOf } from "./merge.ts";

/**
 * Releases und ihre Anhänge: Abbildung der Antworten von Forgejo, Gründe abgelehnter Änderungen und der Rahmen für
 * den Upload. Die Aufrufe stehen in src/server/fns/releases.ts und src/server/release-assets.ts.
 */

type S = components["schemas"];

/** Ein Anhang; Dateien lädt der Browser über Verzweigt, externe Anhänge sind Links woandershin */
export function toAsset(asset: S["Attachment"], owner: string, repo: string, releaseId: number): ReleaseAsset {
  const id = asset.id ?? 0;
  const external = asset.type === "external";
  return {
    id,
    name: asset.name ?? "",
    size: asset.size ?? 0,
    downloads: asset.download_count ?? 0,
    url: external ? (asset.browser_download_url ?? "") : releaseAssetPath(owner, repo, releaseId, id),
    external,
  };
}

/** Ein Release der Liste; `html` sind die schon gerenderten Notizen, `forgejoUrl` die Basis der Quellarchive */
export function toRelease(
  release: S["Release"],
  owner: string,
  repo: string,
  html: string,
  forgejoUrl: string,
): Release {
  const tag = release.tag_name ?? "";
  const id = release.id ?? 0;
  const base = `${forgejoUrl}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/archive/${encodeURIComponent(tag)}`;
  return {
    id,
    tag,
    name: release.name || tag,
    html,
    draft: release.draft ?? false,
    prerelease: release.prerelease ?? false,
    publishedAt: release.published_at ?? release.created_at ?? "",
    author: release.author?.login ?? "",
    assets: (release.assets ?? []).map((asset) => toAsset(asset, owner, repo, id)),
    zip: `${base}.zip`,
    tarball: `${base}.tar.gz`,
  };
}

/** Ein Release zum Bearbeiten, mit dem Rahmen für Uploads aus GET /settings/attachment */
export function toReleaseDetail(
  release: S["Release"],
  owner: string,
  repo: string,
  uploads: ReleaseDetail["uploads"],
): ReleaseDetail {
  const id = release.id ?? 0;
  return {
    id,
    tag: release.tag_name ?? "",
    target: release.target_commitish ?? "",
    name: release.name ?? "",
    // Leere Notizen speichert Verzweigt als Leerzeichen (editRelease in src/server/fns/releases.ts)
    body: release.body?.trim() ? release.body : "",
    draft: release.draft ?? false,
    prerelease: release.prerelease ?? false,
    assets: (release.assets ?? []).map((asset) => toAsset(asset, owner, repo, id)),
    uploads,
  };
}

/**
 * Grund einer abgelehnten Änderung an einem Release (routers/api/v1/repo/release.go): 409, wenn es zum Tag schon ein
 * Release gibt (CreateRelease), 422 für ein leeres Repo („repo is empty“) und geschützte Tags (ProtectedTagName,
 * auch beim Löschen), 404 für ein unbekanntes Ziel („target … not found“) oder ein Release, das es nicht (mehr) gibt,
 * 423 für archivierte Repos, 403 ohne Schreibrecht auf Releases (reqRepoWriter in routers/api/v1/api.go).
 */
export function releaseFailure(status: number, body: string): ReleaseFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 409) return "exists";
  if (status === 422) return text.includes("empty") ? "empty" : "protected";
  if (status === 423) return "archived";
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404) return text.includes("target") ? "target_not_found" : "not_found";
  return "unknown";
}

/**
 * Grund eines abgelehnten Aufrufs zu einem Anhang (routers/api/v1/repo/release_attachment.go): 400 für einen
 * verbotenen Dateityp ([repository.release] ALLOWED_TYPES, upload.ErrFileTypeForbidden), 404 „Attachment is not
 * enabled“ oder ein fehlendes Release oder fehlender Anhang, 413 über der Quota (EnforceQuotaAPI).
 */
export function assetFailure(status: number, body: string): AssetFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 400) return text.includes("file type") ? "type_forbidden" : "name_invalid";
  // Bei Issues und Kommentaren statt 400
  if (status === 422 && text.includes("not allowed")) return "type_forbidden";
  if (status === 413) return "quota";
  if (status === 401 || status === 403 || status === 423) return "forbidden";
  if (status === 404) return text.includes("not enabled") ? "disabled" : "not_found";
  return "unknown";
}

/** Status der Antwort von Verzweigt auf einen Upload, je Grund */
export const ASSET_FAILURE_STATUS: Record<AssetFailure, number> = {
  too_large: 413,
  quota: 413,
  length_required: 411,
  name_invalid: 400,
  type_forbidden: 400,
  disabled: 404,
  not_found: 404,
  forbidden: 403,
  unknown: 502,
};

/** Eine ID aus der URL: nur Ziffern, nichts, was einen Pfad bilden könnte */
export function numericId(value: string): number | null {
  if (!/^[1-9]\d{0,15}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/** Name eines Anhangs: 1 bis 255 Zeichen ohne Steuerzeichen, ohne Leerraum außen */
export function assetName(value: string | null): string | null {
  const name = value?.trim() ?? "";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: genau diese Zeichen sind gemeint
  return name.length > 0 && name.length <= 255 && !/[\x00-\x1f\x7f]/.test(name) ? name : null;
}

/**
 * Obergrenze eines Uploads in Bytes. Die API von Forgejo prüft [attachment] MAX_SIZE bei Anhängen von Releases nicht
 * (CreateReleaseAttachment in routers/api/v1/repo/release_attachment.go speichert alles), nur das Web-UI begrenzt
 * damit seine Uploads (services/context/upload/upload.go). Verzweigt setzt dieselbe Grenze wie das UI von Forgejo,
 * aus GET /settings/attachment (in MB, Standard 2048, modules/setting/attachment.go): eine Stelle für die Admins,
 * und kein Konto kann über Verzweigt mehr hochladen als über Forgejo selbst.
 */
export const uploadLimit = (maxSizeMb: number | undefined): number =>
  Math.max(0, maxSizeMb ?? DEFAULT_MAX_SIZE_MB) * 1024 * 1024;

const DEFAULT_MAX_SIZE_MB = 2048;

/** Größe aus Content-Length; ohne oder mit falscher Angabe lässt sich die Grenze nicht vorher prüfen */
export function uploadSize(
  length: string | null,
  maxBytes: number,
): { ok: true; size: number } | { ok: false; reason: AssetFailure } {
  if (length === null || !/^\d{1,16}$/.test(length)) return { ok: false, reason: "length_required" };
  const size = Number(length);
  return size > maxBytes ? { ok: false, reason: "too_large" } : { ok: true, size };
}

/**
 * Hülle eines multipart/form-data-Körpers mit genau einer Datei im Feld `attachment`. Der Dateiname im Teil ist fest:
 * Forgejo nimmt den Parameter `name` der URL vor dem Dateinamen des Teils (CreateReleaseAttachment), so muss kein
 * Name aus dem Browser in einen Header.
 */
export function multipartEnvelope(boundary: string): { head: Uint8Array; tail: Uint8Array } {
  const encoder = new TextEncoder();
  return {
    head: encoder.encode(
      `--${boundary}\r\nContent-Disposition: form-data; name="attachment"; filename="upload"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    tail: encoder.encode(`\r\n--${boundary}--\r\n`),
  };
}

/**
 * Die Datei aus der Anfrage als multipart-Körper an Forgejo, Stück für Stück durchgereicht statt gepuffert: Verzweigt
 * hält nie die ganze Datei im Speicher. Weicht die Größe von `size` (Content-Length) ab, bricht der Strom ab, damit
 * die Grenze nicht mit einer falschen Angabe zu umgehen ist.
 */
export function multipartStream(
  file: ReadableStream<Uint8Array>,
  size: number,
  boundary: string,
): { body: ReadableStream<Uint8Array>; length: number } {
  const { head, tail } = multipartEnvelope(boundary);
  const reader = file.getReader();
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(head);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        if (sent !== size) return controller.error(new Error("upload shorter than Content-Length"));
        controller.enqueue(tail);
        return controller.close();
      }
      sent += value.byteLength;
      if (sent > size) {
        await reader.cancel();
        return controller.error(new Error("upload longer than Content-Length"));
      }
      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return { body, length: head.byteLength + size + tail.byteLength };
}
