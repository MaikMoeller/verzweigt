import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { RefKind } from "../../lib/paths.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { loadRefNames } from "../ref-list.ts";
import { repoPath, resolveSplat } from "../refs.ts";
import { unwrap } from "./shared.ts";

export const splatSchema = z.object({
  owner: z.string().min(1).max(100),
  repo: z.string().min(1).max(100),
  splat: z.string().max(4096),
});

export const resolveRef = createServerFn({ method: "GET" })
  .validator(splatSchema)
  .handler(async ({ data }) => unwrap(await resolveSplat(data.owner, data.repo, data.splat)));

export type RefList = { branches: string[]; tags: string[]; more: boolean };

/** Branches und Tags für die Auswahl, je höchstens REF_LIMIT; mehr zeigt die Auswahl als Hinweis an */
export const listRefs = createServerFn({ method: "GET" })
  .validator(z.object({ owner: z.string().min(1), repo: z.string().min(1) }))
  .handler(async ({ data }): Promise<RefList> => {
    const path = repoPath(data.owner, data.repo);
    const query = (page: number) => ({ params: { path, query: { page, limit: 100 } } });
    const [branches, tags] = await Promise.all([
      loadRefNames((page) => call(() => forgejo().GET("/repos/{owner}/{repo}/branches", query(page)))),
      loadRefNames((page) => call(() => forgejo().GET("/repos/{owner}/{repo}/tags", query(page)))),
    ]);
    return { branches: branches.names, tags: tags.names, more: branches.more || tags.more };
  });

export type { RefKind };
