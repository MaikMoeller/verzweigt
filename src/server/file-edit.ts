import {
  EDIT_MAX_BYTES,
  type EditableFile,
  type FileFailure,
  type FileForEdit,
  lineEnding,
  type NewFileTarget,
} from "../lib/file-edit.ts";
import { parentPath } from "../lib/paths.ts";
import { listFolder, readRaw } from "./blob.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import { isBinary } from "./highlight.ts";
import { messageOf } from "./merge.ts";
import { resolveSplat } from "./refs.ts";

/** Dateien zum Bearbeiten laden und die Antworten von `…/contents` deuten (routers/api/v1/repo/file.go) */

const LFS_POINTER = "version https://git-lfs.github.com/spec/";

/** Inhalt als Text; was sich nicht unverändert zurückschreiben ließe, bekommt einen Grund */
export function toEditable(bytes: Uint8Array): EditableFile {
  if (bytes.length > EDIT_MAX_BYTES) return { ok: false, reason: "large" };
  if (isBinary(bytes)) return { ok: false, reason: "binary" };
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    if (text.startsWith(LFS_POINTER)) return { ok: false, reason: "lfs" };
    const eol = lineEnding(text);
    return eol ? { ok: true, text, eol } : { ok: false, reason: "line_endings" };
  } catch {
    // Kein UTF-8
    return { ok: false, reason: "binary" };
  }
}

const loadBranch = (owner: string, repo: string, branch: string) =>
  call(() => forgejo().GET("/repos/{owner}/{repo}/branches/{branch}", { params: { path: { owner, repo, branch } } }));

/**
 * Splat als Branch und Pfad; Tags und Commits lassen sich nicht ändern. Dazu, ob ein direkter Commit erlaubt ist, und
 * der Kopf-Commit: Heißt ein Tag wie der Branch, liest `…/contents?ref=` den Tag (gemessen, 17.0.5), der Commit ist
 * eindeutig.
 */
async function onBranch(
  owner: string,
  repo: string,
  splat: string,
): Promise<Result<NewFileTarget & { commit: string }>> {
  const resolved = await resolveSplat(owner, repo, splat);
  if (!resolved.ok) return resolved;
  if (resolved.data.kind !== "branch") return { ok: false, error: "not_found" };
  const { ref, path } = resolved.data;
  const branch = await loadBranch(owner, repo, ref);
  if (!branch.ok) return branch;
  const { user_can_push: canPush = false, commit } = branch.data;
  return { ok: true, data: { branch: ref, dir: path, canPush, commit: commit?.id ?? ref } };
}

/** Ordner für eine neue Datei; er muss noch nicht da sein */
export async function loadNewFileTarget(owner: string, repo: string, splat: string): Promise<Result<NewFileTarget>> {
  const target = await onBranch(owner, repo, splat);
  if (!target.ok) return target;
  const { branch, dir, canPush } = target.data;
  return { ok: true, data: { branch, dir, canPush } };
}

export async function loadFileForEdit(owner: string, repo: string, splat: string): Promise<Result<FileForEdit>> {
  const target = await onBranch(owner, repo, splat);
  if (!target.ok) return target;
  const { branch, dir: path, canPush, commit } = target.data;
  if (!path) return { ok: false, error: "not_found" };
  const meta = await loadMeta(owner, repo, commit, path);
  if (!meta.ok) return meta;
  const file = { branch, path, sha: meta.data.sha, canPush };
  if (meta.data.type !== "file") return { ok: true, data: { ...file, content: { ok: false, reason: "not_file" } } };
  if (meta.data.size > EDIT_MAX_BYTES) return { ok: true, data: { ...file, content: { ok: false, reason: "large" } } };
  const raw = await readRaw(owner, repo, commit, path);
  return raw.ok ? { ok: true, data: { ...file, content: toEditable(raw.data) } } : raw;
}

async function loadMeta(owner: string, repo: string, ref: string, path: string) {
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/contents/{filepath}", {
      params: { path: { owner, repo, filepath: path }, query: { ref } },
    }),
  );
  if (!result.ok) return result;
  if (Array.isArray(result.data)) return { ok: false, error: "not_found" } as const;
  const { sha = "", type = "file", size = 0 } = result.data;
  return { ok: true, data: { sha, type, size } } as const;
}

/**
 * Ob die Datei noch die ist, die die Person gesehen hat. Beim Ändern vergleicht Forgejo selbst (409), beim Löschen
 * übergeht es die mitgeschickte `sha`, und auf eine fehlende Datei antwortet es beim Ändern mit 500 (gemessen, 17.0.5).
 */
export async function fileStillAt(
  key: { owner: string; repo: string },
  branch: string,
  path: string,
  sha: string,
): Promise<Result<boolean>> {
  const head = await loadBranch(key.owner, key.repo, branch);
  if (!head.ok) return head;
  const meta = await loadMeta(key.owner, key.repo, head.data.commit?.id ?? branch, path);
  if (meta.ok) return { ok: true, data: meta.data.sha === sha };
  return meta.error === "not_found" ? { ok: true, data: false } : meta;
}

/** Der nächste Ordner, den es nach dem Löschen noch gibt; Git kennt keine leeren */
export async function remainingFolder(owner: string, repo: string, branch: string, path: string): Promise<string> {
  const head = await loadBranch(owner, repo, branch);
  const commit = head.ok ? (head.data.commit?.id ?? branch) : branch;
  const existing = async (folder: string): Promise<string> =>
    !folder || (await listFolder(owner, repo, commit, folder)).ok ? folder : existing(parentPath(folder));
  return existing(parentPath(path));
}

/** Grund einer Ablehnung, gemessen an Forgejo 17.0.5 */
export function fileFailure(status: number, body: string): FileFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 409) return "conflict";
  if (status === 423) return "archived";
  if (status === 422) {
    if (text.includes("branch already exists")) return "branch_exists";
    if (text.includes("newbranchname")) return "branch_invalid";
    return text.includes("already exists") ? "exists" : "path_invalid";
  }
  if (status === 401 || status === 403) {
    if (text.includes("path is protected")) return "file_protected";
    return text.includes("cannot commit") ? "protected" : "forbidden";
  }
  return status === 404 ? "not_found" : "unknown";
}
