import { treePath } from "./diff-tree.ts";
import type { DiffFile } from "./diff-types.ts";

/**
 * Welche Dateien eines Pull Requests als angesehen markiert sind. Forgejo merkt sich das nur in seiner eigenen
 * Oberfläche; die API kennt es nicht, deshalb liegt es im Browser. Je Datei steht der Abdruck ihres Patches dabei:
 * Ändert ein Push die Datei, passt er nicht mehr, und sie gilt wieder als offen.
 */

export const VIEWED_KEY = "verzweigt-viewed";

/** So viele Pull Requests merkt sich der Browser, der zuletzt geänderte zuerst */
const MAX_PULLS = 50;

type Stored = { pull: string; files: [path: string, digest: string][] }[];

const isPair = (value: unknown): value is [string, string] =>
  Array.isArray(value) && value.length === 2 && value.every((part) => typeof part === "string");

const isStored = (value: unknown): value is Stored =>
  Array.isArray(value) &&
  value.every((entry) => typeof entry?.pull === "string" && Array.isArray(entry.files) && entry.files.every(isPair));

export const pullKey = (owner: string, repo: string, number: number) => `${owner}/${repo}#${number}`.toLowerCase();

/** Was im Speicher steht; Unlesbares zählt als leer */
export function parseViewed(text: string | null): Stored {
  try {
    const stored: unknown = JSON.parse(text ?? "[]");
    return isStored(stored) ? stored : [];
  } catch {
    return [];
  }
}

const filesOf = (stored: Stored, pull: string) => stored.find((entry) => entry.pull === pull)?.files ?? [];

/** Pfade der Dateien, die angesehen sind und sich seitdem nicht geändert haben */
export function viewedPaths(stored: Stored, pull: string, files: DiffFile[]): ReadonlySet<string> {
  const digests = new Map(filesOf(stored, pull));
  return new Set(files.filter((file) => digests.get(treePath(file)) === file.digest).map(treePath));
}

/** Markiert eine Datei oder nimmt die Markierung zurück; ohne Markierung verschwindet der Pull Request */
export function markViewed(stored: Stored, pull: string, file: DiffFile, viewed: boolean): Stored {
  const others = filesOf(stored, pull).filter(([path]) => path !== treePath(file));
  const files: [string, string][] = viewed ? [...others, [treePath(file), file.digest]] : others;
  const rest = stored.filter((entry) => entry.pull !== pull);
  return (files.length > 0 ? [{ pull, files }, ...rest] : rest).slice(0, MAX_PULLS);
}
