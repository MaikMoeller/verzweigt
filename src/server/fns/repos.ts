import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Owner, Page, Repo, RepoSummary } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { toOwner, toRepo, toRepoSummary } from "../forgejo/map.ts";
import { canAnswerTransfer } from "../settings-calls.ts";
import { unwrap, unwrapPage } from "./shared.ts";

/** Sortierungen der Repo-Suche, wie GET /repos/search sie kennt */
export const REPO_SORTS = ["updated", "alpha", "stars", "created", "size"] as const;
export type RepoSort = (typeof REPO_SORTS)[number];

const repoSearchSchema = z.object({
  q: z.string().max(200).default(""),
  sort: z.enum(REPO_SORTS).default("updated"),
  page: z.number().int().min(1).max(10_000).default(1),
  limit: z.number().int().min(1).max(50).default(20),
  ownerId: z.number().int().optional(),
  /** Login zur ownerId, für die Liste ohne Suche, wenn Forgejo die Suche drosselt */
  owner: z.string().max(100).optional(),
});

export type RepoSearch = z.input<typeof repoSearchSchema>;

/** Alphabetisch aufsteigend, alles andere absteigend (neueste, meiste Sterne zuerst) */
const orderFor = (sort: RepoSort) => (sort === "alpha" ? "asc" : "desc");

/**
 * Repos über GET /repos/search. Manche Instanzen drosseln die Suche für anonyme Abrufe (Codeberg antwortet mit 429).
 * Dann zeigt eine Owner-Seite ohne Suchbegriff die einfache Liste GET /users/{owner}/repos (in Forgejos Reihenfolge),
 * Erkunden eine leere Liste mit Hinweis; beide mit `limited`, statt die ganze Seite als Fehler zu zeigen.
 */
export const searchRepos = createServerFn({ method: "GET" })
  .validator(repoSearchSchema)
  .handler(async ({ data }): Promise<Page<RepoSummary>> => {
    const result = await call(() =>
      forgejo().GET("/repos/search", {
        params: {
          query: {
            q: data.q || undefined,
            sort: data.sort,
            order: orderFor(data.sort),
            page: data.page,
            limit: data.limit,
            uid: data.ownerId,
            exclusive: data.ownerId ? true : undefined,
            includeDesc: true,
          },
        },
      }),
    );
    const page = { page: data.page, limit: data.limit };
    if (!result.ok && result.error === "rate_limited") {
      if (!data.owner || data.q) return { items: [], total: 0, ...page, limited: true };
      const list = await call(() =>
        forgejo().GET("/users/{username}/repos", {
          params: { path: { username: data.owner ?? "" }, query: { page: data.page, limit: data.limit } },
        }),
      );
      const { data: repos, total } = unwrapPage(list);
      return { items: repos.map(toRepoSummary), total, ...page, limited: true };
    }
    const { data: body, total } = unwrapPage(result);
    return { items: (body.data ?? []).map(toRepoSummary), total, ...page };
  });

const ownerSchema = z.object({ owner: z.string().min(1).max(100) });

/** Organisation oder Benutzer: zuerst als Organisation, sonst als Benutzer */
export const getOwner = createServerFn({ method: "GET" })
  .validator(ownerSchema)
  .handler(async ({ data }): Promise<Owner> => {
    const org = await call(() => forgejo().GET("/orgs/{org}", { params: { path: { org: data.owner } } }));
    if (org.ok) return toOwner(org.data, true);
    if (org.error !== "not_found") unwrap(org);
    const user = await call(() => forgejo().GET("/users/{username}", { params: { path: { username: data.owner } } }));
    return toOwner(unwrap(user), false);
  });

const repoSchema = z.object({ owner: z.string().min(1).max(100), repo: z.string().min(1).max(100) });

export const getRepo = createServerFn({ method: "GET" })
  .validator(repoSchema)
  .handler(async ({ data }): Promise<Repo> => {
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}", { params: { path: { owner: data.owner, repo: data.repo } } }),
    );
    const repo = toRepo(unwrap(result));
    if (!repo.transfer) return repo;
    const viewer = (await currentSession())?.viewer ?? null;
    return {
      ...repo,
      transfer: { ...repo.transfer, canAnswer: await canAnswerTransfer(repo.transfer.recipient, viewer) },
    };
  });
