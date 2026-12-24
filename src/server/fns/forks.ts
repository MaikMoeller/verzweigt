import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { type ForkResult, type ForkSync, isReservedRepoName, type SyncResult } from "../../lib/fork-types.ts";
import type { Page, RepoSummary } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { refusable } from "../branches.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { toRepoSummary } from "../forgejo/map.ts";
import { forkFailure, loadForkSync, loadForkTargets, syncFailure } from "../forks.ts";
import { slugSchema } from "./settings-actions.ts";
import { unwrap, unwrapPage } from "./shared.ts";

/**
 * Forks eines Repos: auflisten, anlegen und mit der Quelle abgleichen (routers/api/v1/repo/fork.go und sync_fork.go).
 * Schreiben im Namen der angemeldeten Person; die Rechte prüft Forgejo.
 */

const repoSchema = z.object({ owner: slugSchema, repo: slugSchema });

export const forkNameSchema = slugSchema.refine((name) => !isReservedRepoName(name));

const FORKS_PER_PAGE = 20;

/** Forgejo klont beim Forken, bevor es antwortet; bricht die Anfrage ab, verwirft es den Fork wieder */
const FORK_TIMEOUT_MS = 120_000;

/** Die Forks, die die Person (oder anonym jeder) sehen darf */
export const listForks = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ page: z.number().int().min(1).max(10_000).default(1) }))
  .handler(async ({ data }): Promise<Page<RepoSummary>> => {
    const { data: forks, total } = unwrapPage(
      await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/forks", {
          params: {
            path: { owner: data.owner, repo: data.repo },
            query: { page: data.page, limit: FORKS_PER_PAGE },
          },
        }),
      ),
    );
    return { items: forks.map(toRepoSummary), total, page: data.page, limit: FORKS_PER_PAGE };
  });

/** Eigener Account und Organisationen, in die die Person forken darf */
export const listForkTargets = createServerFn({ method: "GET" })
  .validator(z.object({ owner: slugSchema }))
  .handler(async ({ data }): Promise<string[]> => {
    const session = await currentSession();
    if (!session) return unwrap({ ok: false, error: "forbidden" });
    return unwrap(await loadForkTargets(data.owner, session.viewer.login));
  });

/** `target` ist der eigene Login oder eine Organisation */
export const createFork = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ target: slugSchema, name: forkNameSchema }))
  .handler(async ({ data }): Promise<ForkResult> => {
    const session = await currentSession();
    if (!session) return unwrap({ ok: false, error: "forbidden" });
    const own = data.target.toLowerCase() === session.viewer.login.toLowerCase();
    return refusable(
      () =>
        forgejo().POST("/repos/{owner}/{repo}/forks", {
          params: { path: { owner: data.owner, repo: data.repo } },
          body: { name: data.name, ...(own ? {} : { organization: data.target }) },
          fetch: (request) => fetch(request, { signal: AbortSignal.timeout(FORK_TIMEOUT_MS) }),
        }),
      forkFailure,
    );
  });

/** Stand des Standard-Branches gegenüber der Quelle, für Personen mit Schreibrecht am Fork */
export const getForkSync = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ branch: z.string().min(1).max(255) }))
  .handler(async ({ data }): Promise<ForkSync | null> => {
    if (!(await currentSession())) return null;
    return loadForkSync({ owner: data.owner, repo: data.repo }, data.branch);
  });

/** Holt die neuen Commits der Quelle in den Standard-Branch (Fast-forward, ohne Merge-Commit) */
export const syncFork = createServerFn({ method: "POST" })
  .validator(repoSchema)
  .handler(async ({ data }): Promise<SyncResult> => {
    if (!(await currentSession())) return unwrap({ ok: false, error: "forbidden" });
    return refusable(() => forgejo().POST("/repos/{owner}/{repo}/sync_fork", { params: { path: data } }), syncFailure);
  });
