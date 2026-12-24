import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { loadDiffColors, loadFilePatch } from "../diff.ts";

/** Was der Browser zu einem Diff nachlädt: Patches schwerer Dateien beim Aufklappen und die Syntaxfarben */

const name = z.string().min(1).max(100);
const base = { owner: name, repo: name, path: z.string().min(1).max(4096) };

const filePatchSchema = z.union([
  z.object({ ...base, pull: z.number().int().min(1) }),
  z.object({ ...base, sha: z.string().regex(/^[0-9a-f]{4,64}$/i) }),
]);

export const getFilePatch = createServerFn({ method: "GET" })
  .validator(filePatchSchema)
  .handler(async ({ data }) => {
    const { path, ...source } = data;
    return { file: await loadFilePatch(source, path) };
  });

const sha = z.string().regex(/^[0-9a-f]{40,64}$/i);

/** Syntaxfarben zu den Dateien eines Diffs; `sha` ist der Stand, `pull` steht dabei, wenn es ein Pull Request ist */
export const getDiffColors = createServerFn({ method: "GET" })
  .validator(z.object({ owner: name, repo: name, sha, pull: z.number().int().min(1).optional() }))
  .handler(async ({ data: { owner, repo, sha, pull } }) =>
    loadDiffColors({ owner, repo, ...(pull ? { pull } : { sha }) }, sha),
  );
