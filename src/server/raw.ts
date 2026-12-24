import { encodePath } from "../lib/paths.ts";
import { config } from "./config.ts";
import { copyLength } from "./content-length.ts";
import { fetchDownload, isSignedIn } from "./forgejo/client.ts";
import { resolveSplat } from "./refs.ts";
import { RAW_CSP } from "./security.ts";

/**
 * Rohdateien und Avatare über Verzweigt, damit der Browser nie selbst bei Forgejo lädt (ARCHITECTURE.md, Sicherheit).
 * Rohdateien laufen mit RAW_CSP (sandbox) und nosniff; HTML und andere ausführbare Typen gehen als Text hinaus.
 */

const SAFE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
  // SVG als Bild, damit es in READMEs erscheint; Skripte darin verhindert die Sandbox-CSP
  svg: "image/svg+xml",
  pdf: "application/pdf",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
};

/** Content-Type einer Rohdatei nach der Endung: bekannte Medien wie sie sind, alles andere als Text oder Bytes */
export function rawContentType(path: string, binary: boolean): string {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  // Nur eigene Einträge: „x.constructor“ träfe sonst den Prototyp
  if (Object.hasOwn(SAFE_TYPES, extension)) return SAFE_TYPES[extension] as string;
  return binary ? "application/octet-stream" : "text/plain; charset=utf-8";
}

/** Content-Disposition mit Dateinamen nach RFC 6266 (ASCII-Ersatz und UTF-8) */
export function contentDisposition(path: string, download: boolean): string {
  const name = path.split("/").pop() || "download";
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * Angemeldet kann eine Datei aus einem privaten Repo stammen: dann nur der Browser darf sie behalten, kein Proxy
 * dazwischen. Unter einem Commit ändert sie sich nie, unter einem Branch oder Tag schon.
 */
export function rawCacheControl(immutable: boolean, signedIn: boolean): string {
  const scope = signedIn ? "private" : "public";
  return immutable ? `${scope}, max-age=31536000, immutable` : `${scope}, max-age=60`;
}

const notFound = () => new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });

/** GET /:owner/:repo/raw/<ref>/<pfad>[?download=1] */
export async function serveRaw(request: Request, owner: string, repo: string, splat: string): Promise<Response> {
  const resolved = await resolveSplat(owner, repo, splat);
  if (!resolved.ok) return resolved.error === "not_found" ? notFound() : new Response("Bad gateway", { status: 502 });
  const { ref, path } = resolved.data;
  if (!path) return notFound();
  const upstream = await fetchDownload(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/raw/${encodePath(path)}?ref=${encodeURIComponent(ref)}`,
  );
  if (!upstream.ok) return upstream.error === "not_found" ? notFound() : new Response("Bad gateway", { status: 502 });
  const upstreamType = upstream.data.headers.get("content-type") ?? "";
  const binary = !upstreamType.startsWith("text/") && !upstreamType.includes("charset");
  const download = new URL(request.url).searchParams.has("download");
  const headers = new Headers({
    "content-type": rawContentType(path, binary),
    "content-disposition": contentDisposition(path, download),
    "content-security-policy": RAW_CSP,
    "x-content-type-options": "nosniff",
    "cache-control": rawCacheControl(resolved.data.kind === "commit", await isSignedIn()),
    vary: "Cookie",
  });
  copyLength(upstream.data.headers, headers);
  return new Response(upstream.data.body, { status: 200, headers });
}

/** Ob eine Avatar-URL zur konfigurierten Forgejo-Instanz gehört; nur dann holt Verzweigt sie */
export function isForgejoAsset(url: string, forgejo: string): boolean {
  try {
    const target = new URL(url);
    const base = new URL(forgejo);
    return (
      target.origin === base.origin &&
      (target.pathname.startsWith(`${base.pathname.replace(/\/$/, "")}/`) || base.pathname === "/")
    );
  } catch {
    return false;
  }
}

/** GET /api/avatar?url=… : nur Bilder der Forgejo-Instanz, sonst 404 (die Seite zeigt dann Initialen) */
export async function serveAvatar(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!isForgejoAsset(url, config().FORGEJO_URL)) return notFound();
  try {
    const upstream = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
    const type = upstream.headers.get("content-type") ?? "";
    if (!upstream.ok || !type.startsWith("image/")) return notFound();
    return new Response(upstream.body, {
      headers: {
        "content-type": type === "image/svg+xml" ? type : (type.split(";")[0] ?? "image/png"),
        "content-security-policy": RAW_CSP,
        "x-content-type-options": "nosniff",
        "cache-control": "public, max-age=3600",
      },
    });
  } catch {
    return notFound();
  }
}
