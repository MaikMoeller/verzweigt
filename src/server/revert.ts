import type { ReverseFailure } from "../lib/reverse-patch.ts";
import { messageOf } from "./merge.ts";

/** Zurücknehmen eines gemergten Pull Requests: Namen und die Gründe, aus denen es nicht geht */

export type RevertFailure =
  | ReverseFailure
  | "conflict"
  | "exists"
  | "open"
  | "forbidden"
  | "base_missing"
  | "partial"
  | "not_merged"
  | "too_large"
  | "pull_failed"
  | "unknown";

/**
 * `branch` steht dabei, wenn er schon da ist und nur der Pull Request fehlt oder wenn er unvollständig liegen blieb; `number`, wenn einer dazu noch offen ist;
 * `sha` ist der gemergte Commit, den Forgejo selbst zurücknehmen kann.
 */
export type RevertResult =
  | { ok: true; number: number }
  | { ok: false; reason: RevertFailure; branch?: string; number?: number; sha?: string };

/** Der erste Versuch heißt nach der Nummer, weitere bekommen eine Zahl dahinter */
export const revertBranch = (number: number, attempt: number) =>
  attempt === 1 ? `revert-${number}` : `revert-${number}-${attempt}`;

const TITLE_MAX = 255;

/** Titel wie bei git; ein langer wird innerhalb der Anführungszeichen gekürzt */
export function revertTitle(title: string): string {
  const room = TITLE_MAX - 'Revert ""'.length;
  return `Revert "${title.length > room ? `${title.slice(0, room - 1)}…` : title}"`;
}

/**
 * Grund, aus dem Forgejo den umgekehrten Patch nicht anwendet (ApplyDiffPatch in services/repository/files/patch.go),
 * gemessen an 17.0.5: Passt er nicht mehr, kommt 500, angelegt wird dann nichts. Die Ausgabe von git steht nur für
 * Administratoren dabei; ohne sie ist ein Konflikt das Wahrscheinlichste, der Text dazu lässt es offen.
 */
export function revertFailure(status: number, body: string): RevertFailure {
  if (messageOf(body).toLowerCase().includes("branch already exists")) return "exists";
  if (status === 404) return "base_missing";
  if (status === 401 || status === 403 || status === 423) return "forbidden";
  return status === 500 ? "conflict" : "unknown";
}
