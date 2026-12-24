import { hasDotSegment, normalizePath } from "./paths.ts";
import type { Repo } from "./types.ts";

/** Dateien im Browser bearbeiten, anlegen und löschen: gemeinsame Typen und reine Funktionen */

export type LineEnding = "lf" | "crlf";

/** Warum sich eine Datei nicht im Browser bearbeiten lässt */
export type NotEditable = "binary" | "large" | "line_endings" | "lfs" | "not_file";

export type EditableFile =
  | { ok: true; text: string; eol: LineEnding }
  | {
      ok: false;
      reason: NotEditable;
    };

/** Datei auf einem Branch, `canPush`: direkt auf ihn (Branch-Schutz) */
export type FileForEdit = { branch: string; path: string; sha: string; canPush: boolean; content: EditableFile };

export type NewFileTarget = { branch: string; dir: string; canPush: boolean };

export type FileFailure =
  | "conflict"
  | "exists"
  | "path_invalid"
  | "branch_exists"
  | "branch_invalid"
  | "protected"
  | "file_protected"
  | "forbidden"
  | "archived"
  | "not_found"
  | "large"
  | "unknown";

/** `dir`: nach dem Löschen der nächste Ordner, den es noch gibt */
export type FileResult = { ok: true; branch: string; path: string; dir: string } | { ok: false; reason: FileFailure };

/** Größer wird im Browser nichts bearbeitet, wie in der Ansicht (HIGHLIGHT_MAX_BYTES) */
export const EDIT_MAX_BYTES = 512 * 1024;

/** Etwas mehr als beim Laden, damit eine Datei an der Grenze wachsen darf */
export const SAVE_MAX_LENGTH = 2 * EDIT_MAX_BYTES;

/**
 * Zeilenenden einer Datei; null, wenn sie gemischt sind: Ein Textfeld kennt nur \n, das Speichern würde dann Zeilen
 * ändern, die niemand angefasst hat.
 */
export function lineEnding(text: string): LineEnding | null {
  const all = text.match(/\r\n|\r|\n/g) ?? [];
  if (all.every((ending) => ending === "\n")) return "lf";
  return all.every((ending) => ending === "\r\n") ? "crlf" : null;
}

export const withLineEnding = (text: string, eol: LineEnding): string => {
  const unix = text.replace(/\r\n?/g, "\n");
  return eol === "crlf" ? unix.replaceAll("\n", "\r\n") : unix;
};

/**
 * Eingetippter Pfad ohne überflüssige Schrägstriche und ohne Leerraum um den Dateinamen; null, wenn Git ihn nicht
 * kennt. Ordner bleiben, wie sie sind, ebenso der Pfad der geöffneten Datei (`current`): Git erlaubt Leerzeichen am
 * Rand, „ docs“ und „docs“ sind zwei Ordner.
 */
export function filePath(input: string, current?: string): string | null {
  if (input === current) return input;
  const path = normalizePath(input);
  const name = path.slice(path.lastIndexOf("/") + 1).trim();
  const trimmed = path.slice(0, path.lastIndexOf("/") + 1) + name;
  return name === "" || input.trimEnd().endsWith("/") || hasDotSegment(trimmed) ? null : trimmed;
}

/** Längster Pfad, den Verzweigt annimmt (PATH_MAX unter Linux) */
export const PATH_MAX_LENGTH = 4096;

/** Vorschlag für einen neuen Branch wie in Forgejo: `login-patch-1`, die nächste freie Zahl */
export function patchBranch(login: string, taken: string[]): string {
  const names = new Set(taken);
  const free = (number: number): string => {
    const name = `${login.toLowerCase()}-patch-${number}`;
    return names.has(name) ? free(number + 1) : name;
  };
  return free(1);
}

/** Ob die Person Dateien ändern darf; archivierte Repos und Mirrors nehmen keine Commits an */
export const canEditFiles = (repo: Repo): boolean => repo.canPush && !repo.archived && !repo.mirror && !repo.empty;

/** Die Commit-Nachricht, die Forgejo ohne eigene nimmt; sie steht in Git und ist deshalb nicht übersetzt */
export const defaultMessage = (action: "Add" | "Update" | "Delete", path: string) => `${action} ${path}`.trim();
