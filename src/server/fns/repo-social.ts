import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Page, RepoSummary } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, callNoContent, forgejo } from "../forgejo/client.ts";
import { toRepoSummary } from "../forgejo/map.ts";
import { unwrap, unwrapPage } from "./shared.ts";

/** Stern und Beobachten der angemeldeten Person an einem Repo, dazu die Liste ihrer Sterne */

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

export type RepoSocial = { starred: boolean; watching: boolean };

/** Anonym beides false; Forgejo antwortet mit 404, wenn kein Stern bzw. kein Abo besteht */
export const getRepoSocial = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(async ({ data }): Promise<RepoSocial> => {
    if (!(await currentSession())) return { starred: false, watching: false };
    const path = { owner: data.owner, repo: data.repo };
    const [starred, watching] = await Promise.all([
      callNoContent(() => forgejo().GET("/user/starred/{owner}/{repo}", { params: { path } })),
      call(() => forgejo().GET("/repos/{owner}/{repo}/subscription", { params: { path } })),
    ]);
    return { starred: starred.ok, watching: watching.ok && (watching.data.subscribed ?? false) };
  });

const STARS_PER_PAGE = 20;

/** Repos mit einem Stern der angemeldeten Person (GetMyStarredRepos in routers/api/v1/user/star.go) */
export const listStarred = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).max(10_000).default(1) }))
  .handler(async ({ data }): Promise<Page<RepoSummary>> => {
    await requireSession();
    const { data: repos, total } = unwrapPage(
      await call(() =>
        forgejo().GET("/user/starred", { params: { query: { page: data.page, limit: STARS_PER_PAGE } } }),
      ),
    );
    return { items: repos.map(toRepoSummary), total, page: data.page, limit: STARS_PER_PAGE };
  });

export const setStar = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ on: z.boolean() }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    const path = { owner: data.owner, repo: data.repo };
    unwrap(
      await callNoContent(() =>
        data.on
          ? forgejo().PUT("/user/starred/{owner}/{repo}", { params: { path } })
          : forgejo().DELETE("/user/starred/{owner}/{repo}", { params: { path } }),
      ),
    );
  });

export const setWatch = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ on: z.boolean() }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    const path = { owner: data.owner, repo: data.repo };
    unwrap(
      await callNoContent(() =>
        data.on
          ? forgejo().PUT("/repos/{owner}/{repo}/subscription", { params: { path } })
          : forgejo().DELETE("/repos/{owner}/{repo}/subscription", { params: { path } }),
      ),
    );
  });
