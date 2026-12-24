import type { ReleaseAsset } from "./types.ts";

/** Releases anlegen, bearbeiten und löschen, ihre Anhänge: Typen der Oberfläche und Gründe, aus denen Forgejo ablehnt */

export type ReleaseFailure =
  | "exists"
  | "protected"
  | "empty"
  | "target_not_found"
  | "tag_invalid"
  | "archived"
  | "forbidden"
  | "not_found"
  | "unknown";

export type ReleaseResult = { ok: true } | { ok: false; reason: ReleaseFailure };

export type CreateReleaseResult = { ok: true; id: number } | { ok: false; reason: ReleaseFailure };

export type AssetFailure =
  | "too_large"
  | "length_required"
  | "name_invalid"
  | "type_forbidden"
  | "quota"
  | "disabled"
  | "forbidden"
  | "not_found"
  | "unknown";

export type AssetResult = { ok: true } | { ok: false; reason: AssetFailure };

/** Antwort von Verzweigt auf einen Upload; `uuid` ist der neue Anhang unter /attachments/{uuid} */
export type UploadResult = { ok: true; uuid: string } | { ok: false; reason: AssetFailure };

/** Ein Release zum Bearbeiten: Notizen als Markdown, dazu, ob und wie groß Anhänge hochgeladen werden dürfen */
export type ReleaseDetail = {
  id: number;
  tag: string;
  target: string;
  name: string;
  body: string;
  draft: boolean;
  prerelease: boolean;
  assets: ReleaseAsset[];
  uploads: { enabled: boolean; maxBytes: number };
};

/** Die Felder des Formulars, für Anlegen und Bearbeiten */
export type ReleaseInput = { name: string; body: string; draft: boolean; prerelease: boolean };

/**
 * Ob ein Tag-Name ein gültiger Git-Ref ist (Regeln von `git check-ref-format`). Forgejo prüft ihn erst beim Anlegen
 * des Tags und antwortet dann mit 500 statt mit einem Grund (ErrInvalidTagName fällt in CreateRelease,
 * routers/api/v1/repo/release.go, in den letzten Zweig); deshalb prüft Verzweigt vorher selbst.
 */
export function isValidTagName(name: string): boolean {
  if (name === "" || name === "@" || name.length > 255) return false;
  // Steuerzeichen, Leerzeichen und ~ ^ : ? * [ \ sind in Refs verboten
  // biome-ignore lint/suspicious/noControlCharactersInRegex: genau diese Zeichen sind gemeint
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(name)) return false;
  if (name.includes("..") || name.includes("@{") || name.endsWith(".")) return false;
  return name.split("/").every((part) => part !== "" && !part.startsWith(".") && !part.endsWith(".lock"));
}

const repoBase = (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

/** Download eines Anhangs über Verzweigt (src/server/release-assets.ts) */
export const releaseAssetPath = (owner: string, repo: string, release: number, asset: number) =>
  `${repoBase(owner, repo)}/releases/${release}/assets/${asset}`;

/** Ziel des Uploads; der Name geht als Parameter mit, die Datei als Inhalt der Anfrage */
export const releaseUploadPath = (owner: string, repo: string, release: number, name: string) =>
  `${repoBase(owner, repo)}/releases/${release}/upload?name=${encodeURIComponent(name)}`;
