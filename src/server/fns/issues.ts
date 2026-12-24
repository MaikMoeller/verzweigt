import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { canFilterByLabel, ISSUE_SORTS, LOGIN_MAX } from "../../lib/issue-search.ts";
import { LABEL_NAME_MAX } from "../../lib/labels.ts";
import { MILESTONE_TITLE_MAX } from "../../lib/milestones.ts";
import type { IssuePage, IssueSummary, Milestone, Page } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { countIssues, fetchIssues, ISSUE_LIMIT, resolveIssueQuery } from "../issue-list.ts";
import { loadIssuePage } from "../issue-page.ts";
import { toIssueSummary, toMilestone } from "../issues.ts";
import { unwrap, unwrapPage } from "./shared.ts";

const name = z.string().min(1).max(100);
const repoSchema = z.object({ owner: name, repo: name });

export const ISSUE_STATES = ["open", "closed"] as const;

export const issueListSchema = repoSchema.extend({
  type: z.enum(["issues", "pulls"]).default("issues"),
  state: z.enum(ISSUE_STATES).default("open"),
  q: z.string().max(200).default(""),
  // Forgejo trennt `labels` an Kommas und sucht nur nach Namen (routers/api/v1/repo/issue.go)
  labels: z.array(z.string().max(LABEL_NAME_MAX).refine(canFilterByLabel)).max(20).default([]),
  milestone: z.string().max(MILESTONE_TITLE_MAX).default(""),
  author: z.string().max(LOGIN_MAX).default(""),
  assignee: z.string().max(LOGIN_MAX).default(""),
  sort: z.enum(ISSUE_SORTS).default(""),
  page: z.number().int().min(1).max(10_000).default(1),
});

export type IssueList = Page<IssueSummary> & { counts: { open: number; closed: number } };

/** Issues oder Pull Requests eines Repos (Forgejo trennt sie mit `type`), mit der Zahl offener und geschlossener für die Umschalter */
export const listIssues = createServerFn({ method: "GET" })
  .validator(issueListSchema)
  .handler(async ({ data }): Promise<IssueList> => {
    const path = { owner: data.owner, repo: data.repo };
    const query = await resolveIssueQuery(path, data);
    if (!query) return { items: [], total: 0, page: data.page, limit: ISSUE_LIMIT, counts: { open: 0, closed: 0 } };
    const [list, counts] = await Promise.all([
      fetchIssues(path, query, { state: data.state, page: data.page, limit: ISSUE_LIMIT }),
      countIssues(path, query),
    ]);
    const { data: issues, total } = unwrapPage(list);
    return { items: issues.map(toIssueSummary), total, page: data.page, limit: ISSUE_LIMIT, counts };
  });

/** Ein Issue mit Timeline, gerendertem Text und dem, was die Seitenleiste zum Bearbeiten braucht */
export const getIssuePage = createServerFn({ method: "GET" })
  .validator(repoSchema.extend({ number: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<IssuePage> => (await loadIssuePage(data.owner, data.repo, data.number)).page);

export const milestoneListSchema = repoSchema.extend({
  state: z.enum(ISSUE_STATES).default("open"),
  page: z.number().int().min(1).max(10_000).default(1),
});

/** Meilensteine eines Repos mit Fortschritt */
export const listMilestones = createServerFn({ method: "GET" })
  .validator(milestoneListSchema)
  .handler(async ({ data }): Promise<Page<Milestone>> => {
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/milestones", {
        params: {
          path: { owner: data.owner, repo: data.repo },
          query: { state: data.state, page: data.page, limit: ISSUE_LIMIT },
        },
      }),
    );
    const { data: items, total } = unwrapPage(result);
    return { items: items.map(toMilestone), total, page: data.page, limit: ISSUE_LIMIT };
  });

export const MY_ISSUE_FILTERS = ["created", "assigned", "mentioned"] as const;

export const myIssuesSchema = z.object({
  filter: z.enum(MY_ISSUE_FILTERS).default("created"),
  state: z.enum(ISSUE_STATES).default("open"),
  q: z.string().max(200).default(""),
  page: z.number().int().min(1).max(10_000).default(1),
});

/** Issues der angemeldeten Person über alle Repos: eröffnet, zugewiesen oder erwähnt */
export const listMyIssues = createServerFn({ method: "GET" })
  .validator(myIssuesSchema)
  .handler(async ({ data }): Promise<Page<IssueSummary>> => {
    if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
    const result = await call(() =>
      forgejo().GET("/repos/issues/search", {
        params: {
          query: {
            type: "issues",
            state: data.state,
            q: data.q || undefined,
            [data.filter]: true,
            page: data.page,
            limit: ISSUE_LIMIT,
          },
        },
      }),
    );
    const { data: items, total } = unwrapPage(result);
    return { items: items.map(toIssueSummary), total, page: data.page, limit: ISSUE_LIMIT };
  });
