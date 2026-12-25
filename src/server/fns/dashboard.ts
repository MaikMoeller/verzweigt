import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isBroken } from "../../lib/pull-filters.ts";
import type { PullSummary } from "../../lib/pull-list-types.ts";
import type { Activity, IssueSummary, Owner, Page, RepoSummary } from "../../lib/types.ts";
import { toActivity } from "../activity.ts";
import { currentSession } from "../auth/session.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { toOwner, toRepoSummary } from "../forgejo/map.ts";
import { loadInbox } from "../inbox.ts";
import { toIssueSummary } from "../issues.ts";
import { unwrap, unwrapPage } from "./shared.ts";

export type Dashboard = {
  feed: Page<Activity>;
  repos: RepoSummary[];
  orgs: Owner[];
};

const FEED_LIMIT = 20;

/**
 * Startseite nach der Anmeldung: Aktivität in den eigenen Repos und Organisationen (der Feed, den Forgejo auf seinem
 * Dashboard zeigt), dazu die zuletzt geänderten eigenen Repos und die Organisationen.
 */
export const getDashboard = createServerFn({ method: "GET" })
  .validator(z.object({ page: z.number().int().min(1).max(1000).default(1) }))
  .handler(async ({ data }): Promise<Dashboard> => {
    const session = await currentSession();
    if (!session) unwrap({ ok: false, error: "forbidden" });
    const login = session?.viewer.login ?? "";
    const [feed, repos, orgs] = await Promise.all([
      call(() =>
        forgejo().GET("/users/{username}/activities/feeds", {
          params: {
            path: { username: login },
            query: { "only-performed-by": false, page: data.page, limit: FEED_LIMIT },
          },
        }),
      ),
      call(() => forgejo().GET("/user/repos", { params: { query: { order_by: "recentupdate", limit: 8 } } })),
      call(() => forgejo().GET("/user/orgs", { params: { query: { limit: 50 } } })),
    ]);
    const { data: activities, total } = unwrapPage(feed);
    return {
      feed: { items: activities.map(toActivity), total, page: data.page, limit: FEED_LIMIT },
      repos: unwrap(repos).map(toRepoSummary),
      orgs: unwrap(orgs).map((org) => toOwner(org, true)),
    };
  });

/** Was auf die angemeldete Person wartet, je Gruppe die ersten Einträge; `total` zählt Forgejo über alle */
export type Waiting = {
  reviews: { items: PullSummary[]; total: number };
  /** Eigene Pull Requests mit roten Prüfungen oder Konflikt, unter den zuletzt geänderten */
  broken: PullSummary[];
  /** Es gibt mehr eigene offene Pull Requests, als dafür angesehen werden */
  ownUnchecked: boolean;
  assigned: { items: IssueSummary[]; total: number };
};

const WAITING_LIMIT = 5;

/** So viele eigene Pull Requests werden nach roten Prüfungen und Konflikten angesehen, je drei Abfragen */
export const OWN_PULLS_CHECKED = 10;

/**
 * „Wartet auf dich“ auf dem Dashboard: angeforderte Reviews, eigene Pull Requests, die hängen, und zugewiesene Issues.
 * Die Seite lädt es nach, damit die Aktivität nicht auf die Abfragen je Pull Request wartet.
 */
export const getWaiting = createServerFn({ method: "GET" }).handler(async (): Promise<Waiting> => {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
  const inbox = (group: "review" | "created", limit: number) => loadInbox({ group, owner: "", page: 1, limit });
  const [reviews, own, assigned] = await Promise.all([
    inbox("review", WAITING_LIMIT),
    inbox("created", OWN_PULLS_CHECKED),
    call(() =>
      forgejo().GET("/repos/issues/search", {
        params: {
          query: { type: "issues", state: "open", assigned: true, sort: "recentupdate", limit: WAITING_LIMIT },
        },
      }),
    ),
  ]);
  const { data: issues, total } = unwrapPage(assigned);
  return {
    reviews,
    broken: own.items.filter(isBroken).slice(0, WAITING_LIMIT),
    ownUnchecked: own.total > own.items.length,
    assigned: { items: issues.map(toIssueSummary), total },
  };
});
