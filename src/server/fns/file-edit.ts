import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type FileForEdit,
  type FileResult,
  filePath,
  type NewFileTarget,
  PATH_MAX_LENGTH,
  SAVE_MAX_LENGTH,
  withLineEnding,
} from "../../lib/file-edit.ts";
import { hasDotSegment, parentPath } from "../../lib/paths.ts";
import { splatSchema } from "../../lib/schemas/refs.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import { currentSession } from "../auth/session.ts";
import { refusable } from "../branches.ts";
import { fileFailure, fileStillAt, loadFileForEdit, loadNewFileTarget, remainingFolder } from "../file-edit.ts";
import { forgejo } from "../forgejo/client.ts";
import { unwrap } from "./shared.ts";

/**
 * Dateien im Browser bearbeiten, anlegen und löschen (`…/contents/{filepath}`), je ein Commit im Namen der
 * angemeldeten Person; Rechte, Branch-Schutz und geschützte Dateien prüft Forgejo.
 */

/** Wie eingetippt; `filePath` räumt auf, außer es ist der Pfad der geöffneten Datei */
const typedPath = z.string().max(PATH_MAX_LENGTH);

/** Pfad einer Datei, die es gibt: nie umschreiben, sonst träfe der Commit eine andere */
const existingPath = z
  .string()
  .min(1)
  .max(PATH_MAX_LENGTH)
  .refine((value) => !hasDotSegment(value) && !value.endsWith("/"));

const commitSchema = z.object({
  owner: slugSchema,
  repo: slugSchema,
  branch: z.string().min(1).max(255),
  /** Neuer Branch ab `branch`; ohne geht der Commit direkt darauf */
  newBranch: z.string().trim().min(1).max(100).optional(),
  /** Leer nimmt Forgejo „Add/Update/Delete <Pfad>“ */
  message: z.string().trim().max(10_000),
});

const contentSchema = z.object({
  text: z.string().max(SAVE_MAX_LENGTH),
  eol: z.enum(["lf", "crlf"]),
});

const sha = z.string().regex(/^[0-9a-f]{40,64}$/);

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

const encode = (data: z.infer<typeof contentSchema>) =>
  Buffer.from(withLineEnding(data.text, data.eol), "utf8").toString("base64");

const target = (data: z.infer<typeof commitSchema>) => ({
  branch: data.branch,
  new_branch: data.newBranch,
  message: data.message,
});

const params = (data: { owner: string; repo: string }, filepath: string) => ({
  path: { owner: data.owner, repo: data.repo, filepath },
});

export const getFileForEdit = createServerFn({ method: "GET" })
  .validator(splatSchema)
  .handler(async ({ data }): Promise<FileForEdit> => {
    await requireSession();
    return unwrap(await loadFileForEdit(data.owner, data.repo, data.splat));
  });

export const getNewFileTarget = createServerFn({ method: "GET" })
  .validator(splatSchema)
  .handler(async ({ data }): Promise<NewFileTarget> => {
    await requireSession();
    return unwrap(await loadNewFileTarget(data.owner, data.repo, data.splat));
  });

export const createFile = createServerFn({ method: "POST" })
  .validator(commitSchema.extend(contentSchema.shape).extend({ path: typedPath }))
  .handler(async ({ data }): Promise<FileResult> => {
    await requireSession();
    const path = filePath(data.path);
    if (path === null) return { ok: false, reason: "path_invalid" };
    const result = await refusable(
      () =>
        forgejo().POST("/repos/{owner}/{repo}/contents/{filepath}", {
          params: params(data, path),
          body: { ...target(data), content: encode(data) },
        }),
      fileFailure,
    );
    if (!result.ok) return result;
    return { ok: true, branch: data.newBranch ?? data.branch, path, dir: parentPath(path) };
  });

/** Ändert eine Datei und benennt sie um, wenn `path` ein anderer ist als `from` */
export const updateFile = createServerFn({ method: "POST" })
  .validator(commitSchema.extend(contentSchema.shape).extend({ path: typedPath, from: existingPath, sha }))
  .handler(async ({ data }): Promise<FileResult> => {
    await requireSession();
    const path = filePath(data.path, data.from);
    if (path === null) return { ok: false, reason: "path_invalid" };
    if (!unwrap(await fileStillAt(data, data.branch, data.from, data.sha))) return { ok: false, reason: "conflict" };
    const result = await refusable(
      () =>
        forgejo().PUT("/repos/{owner}/{repo}/contents/{filepath}", {
          params: params(data, path),
          body: {
            ...target(data),
            content: encode(data),
            sha: data.sha,
            from_path: data.from === path ? undefined : data.from,
          },
        }),
      fileFailure,
    );
    if (!result.ok) return result;
    return { ok: true, branch: data.newBranch ?? data.branch, path, dir: parentPath(path) };
  });

export const deleteFile = createServerFn({ method: "POST" })
  .validator(commitSchema.extend({ path: existingPath, sha }))
  .handler(async ({ data }): Promise<FileResult> => {
    await requireSession();
    if (!unwrap(await fileStillAt(data, data.branch, data.path, data.sha))) return { ok: false, reason: "conflict" };
    const result = await refusable(
      () =>
        forgejo().DELETE("/repos/{owner}/{repo}/contents/{filepath}", {
          params: params(data, data.path),
          body: { ...target(data), sha: data.sha },
        }),
      fileFailure,
    );
    if (!result.ok) return result;
    const branch = data.newBranch ?? data.branch;
    return { ok: true, branch, path: data.path, dir: await remainingFolder(data.owner, data.repo, branch, data.path) };
  });
