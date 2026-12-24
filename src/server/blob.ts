import { encodePath } from "../lib/paths.ts";
import type { Blob, Entry } from "../lib/types.ts";
import { call, fetchRaw, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { sortEntries, toEntry } from "./forgejo/map.ts";
import {
  HIGHLIGHT_MAX_BYTES,
  HIGHLIGHT_MAX_LINES,
  highlightLines,
  isBinary,
  languageFor,
  splitLines,
} from "./highlight.ts";
import { renderMarkdown } from "./markdown.ts";

/** Ordner und Dateien eines Refs (Datei-Browser, Repo-Übersicht) */

export async function listFolder(owner: string, repo: string, ref: string, path: string): Promise<Result<Entry[]>> {
  const result = path
    ? await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/contents/{filepath}", {
          params: { path: { owner, repo, filepath: path }, query: { ref } },
        }),
      )
    : await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/contents", { params: { path: { owner, repo }, query: { ref } } }),
      );
  if (!result.ok) return result;
  // Die Wurzel eines Branches ohne Dateien ist null (gemessen, 17.0.5)
  if (!path && result.data === null) return { ok: true, data: [] };
  // Bei einer Datei liefert Forgejo ein Objekt statt einer Liste
  if (!Array.isArray(result.data)) return { ok: false, error: "not_found" };
  return { ok: true, data: sortEntries(result.data.map(toEntry)) };
}

const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i;
export const MARKDOWN = /\.(md|markdown|mdown|mkd)$/i;

export async function readRaw(owner: string, repo: string, ref: string, path: string): Promise<Result<Uint8Array>> {
  const result = await fetchRaw(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/raw/${encodePath(path)}?ref=${encodeURIComponent(ref)}`,
  );
  if (!result.ok) return result;
  return { ok: true, data: new Uint8Array(await result.data.arrayBuffer()) };
}

/** Was die Dateiansicht zeigt: Code, gerendertes Markdown, Bild, oder bei Binär und zu groß nur den Download */
export async function describeBlob(file: {
  owner: string;
  repo: string;
  ref: string;
  path: string;
  size: number;
}): Promise<Result<Blob>> {
  if (IMAGE.test(file.path)) return { ok: true, data: { kind: "image", size: file.size } };
  if (file.size > HIGHLIGHT_MAX_BYTES) return { ok: true, data: { kind: "large", size: file.size } };
  const raw = await readRaw(file.owner, file.repo, file.ref, file.path);
  if (!raw.ok) return raw;
  if (isBinary(raw.data)) return { ok: true, data: { kind: "binary", size: file.size } };
  const text = new TextDecoder().decode(raw.data);
  const lineCount = splitLines(text).length;
  if (lineCount > HIGHLIGHT_MAX_LINES) return { ok: true, data: { kind: "large", size: file.size } };
  const language = languageFor(file.path);
  const lines = await highlightLines(text, language);
  if (MARKDOWN.test(file.path)) {
    const html = await renderMarkdown(text, { ...file, kind: "document" });
    if (html.ok) return { ok: true, data: { kind: "markdown", html: html.data, lines, size: file.size, lineCount } };
  }
  return { ok: true, data: { kind: "code", lines, size: file.size, language, lineCount } };
}
