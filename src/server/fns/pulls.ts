import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hasDotSegment } from "../../lib/paths.ts";
import type { PullList, PullSignals } from "../../lib/pull-list-types.ts";
import { issueListSchema } from "../../lib/schemas/issues.ts";
import type { CommitSummary, Page, Pull, PullFiles, PullPage, Review, ReviewThread } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { loadDiff } from "../diff.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { toCommitSummary } from "../forgejo/map.ts";
import { countIssues, ISSUE_LIMIT, resolveIssueQuery } from "../issue-list.ts";
import { loadIssuePage } from "../issue-page.ts";
import { renderMarkdown } from "../markdown.ts";
import { isBehind, mergeStyles, scheduledAutoMerge, updateStyles } from "../merge.ts";
import { loadPullDetails, loadPulls, loadRequiredApprovals, loadViewer } from "../pull-list.ts";
import { toChecks, toPullParts, toPullRef, toPullSignals, toPullSummary, toReview, toThreads } from "../pulls.ts";
import { unwrap, unwrapPage } from "./shared.ts";

/** Pull Requests: Unterhaltung mit Reviews und Prüfungen, Dateien, Commits */

const name = z.string().min(1).max(100);
const pullSchema = z.object({ owner: name, repo: name, number: z.number().int().min(1) });

/** Zeilenkommentare der letzten so vielen Reviews; je Review ein Aufruf an Forgejo */
const REVIEW_LIMIT = 50;

type Path = { owner: string; repo: string; index: number };

async function renderAll<T extends { body: string; bodyHtml: string }>(items: T[], owner: string, repo: string) {
  return Promise.all(
    items.map(async (item) => {
      const html = item.body ? await renderMarkdown(item.body, { owner, repo, kind: "comment" }) : null;
      return { ...item, bodyHtml: html?.ok ? html.data : "" };
    }),
  );
}

/** Reviews mit gerendertem Text und ihre Zeilenkommentare als Fäden */
async function loadReviews(path: Path): Promise<{ reviews: Review[]; threads: ReviewThread[] }> {
  const list = unwrap(
    await call(() =>
      // Ohne `page` liefert Forgejo alle Reviews, `limit` allein wirkt nicht (FindReviews in models/issues/review_list.go)
      forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/reviews", { params: { path } }),
    ),
  );
  const withComments = list
    .filter((review) => (review.comments_count ?? 0) > 0 && review.state !== "PENDING")
    .slice(-REVIEW_LIMIT);
  const comments = await Promise.all(
    withComments.map(async (review) => {
      const result = await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/reviews/{id}/comments", {
          params: { path: { ...path, id: review.id ?? 0 } },
        }),
      );
      return result.ok ? result.data : [];
    }),
  );
  const threads = await Promise.all(
    toThreads(comments.flat()).map(async (thread) => ({
      ...thread,
      comments: await renderAll(thread.comments, path.owner, path.repo),
    })),
  );
  // Der Text eines Reviews steht mit dem Eintrag in der Timeline
  const reviews = list.map(toReview).filter((review): review is Review => review !== null);
  return { reviews, threads };
}

/**
 * Pull Requests eines Repos mit Konflikt, Entwurf und Größe je Zeile. Prüfungen und Reviews brauchen je offener Zeile
 * eigene Abfragen; die Seite holt sie danach mit listPullSignals, damit die Liste nicht darauf wartet. Die Zahlen für
 * die Umschalter zählt die Issue-Liste mit denselben Filtern.
 */
export const listPulls = createServerFn({ method: "GET" })
  .validator(issueListSchema.omit({ type: true }))
  .handler(async ({ data }): Promise<PullList> => {
    const path = { owner: data.owner, repo: data.repo };
    const page = { page: data.page, limit: ISSUE_LIMIT };
    const query = await resolveIssueQuery(path, { ...data, type: "pulls" });
    if (!query) return { items: [], total: 0, ...page, counts: { open: 0, closed: 0 }, open: [] };
    const [{ pulls, total }, counts] = await Promise.all([
      loadPulls(path, query, { state: data.state, ...page }),
      countIssues(path, query),
    ]);
    const items = pulls.map((pull) => toPullSummary(path, pull, null, null));
    return { items, total, ...page, counts, open: pulls.filter((pull) => pull.state === "open").map(toPullRef) };
  });

const refSchema = z.object({
  number: z.number().int().min(1),
  sha: z.string().regex(/^[0-9a-f]{40,64}$|^$/),
  base: z
    .string()
    .max(255)
    .refine((ref) => !hasDotSegment(ref)),
  author: z.string().max(100),
  teams: z.array(z.number().int()).max(100),
});

/**
 * Prüfungen, Reviews und Pflicht-Zustimmungen zu den offenen Zeilen einer Liste, je Nummer: je Zeile zwei Abfragen
 * parallel, höchstens ISSUE_LIMIT Zeilen, dazu eine je Ziel-Branch; nichts wird gespeichert. POST, weil 25 SHAs mit
 * Branches in der Adresse die 8 KB sprengen können, die viele Proxys zulassen.
 */
export const listPullSignals = createServerFn({ method: "POST" })
  .validator(z.object({ owner: name, repo: name, pulls: z.array(refSchema).max(ISSUE_LIMIT) }))
  .handler(async ({ data }): Promise<Record<number, PullSignals>> => {
    const path = { owner: data.owner, repo: data.repo };
    const [details, viewer, required] = await Promise.all([
      Promise.all(data.pulls.map((pull) => loadPullDetails(path, pull))),
      loadViewer(data.pulls),
      loadRequiredApprovals(path, data.pulls),
    ]);
    return Object.fromEntries(
      data.pulls.map((pull, index) => {
        const loaded = details[index] ?? { checks: "" as const, reviews: [] };
        const requiredApprovals = required.get(pull.base) ?? 1;
        return [pull.number, toPullSignals(pull, { ...loaded, requiredApprovals }, viewer)];
      }),
    );
  });

/** Ein Pull Request mit Timeline, Reviews, Fäden, Prüfungen und dem, was der Merge braucht */
export const getPullPage = createServerFn({ method: "GET" })
  .validator(pullSchema)
  .handler(async ({ data }): Promise<PullPage> => {
    const path = { owner: data.owner, repo: data.repo, index: data.number };
    const [pullResult, base, review, session] = await Promise.all([
      call(() => forgejo().GET("/repos/{owner}/{repo}/pulls/{index}", { params: { path } })),
      loadIssuePage(data.owner, data.repo, data.number),
      loadReviews(path),
      currentSession(),
    ]);
    const pull = unwrap(pullResult);
    const issue: Pull = { ...base.page.issue, ...toPullParts(pull) };
    const status = issue.head.sha
      ? await call(() =>
          forgejo().GET("/repos/{owner}/{repo}/commits/{ref}/status", {
            params: { path: { owner: data.owner, repo: data.repo, ref: issue.head.sha }, query: { limit: 100 } },
          }),
        )
      : null;
    const { styles, preferred } = mergeStyles(base.repo);
    const open = issue.state === "open" && !issue.merged;
    const sameRepo = issue.head.owner === issue.base.owner && issue.head.repo === issue.base.repo;
    const update = updateStyles(base.repo, sameRepo);
    const author = session !== null && session.viewer.login === issue.author.login;
    return {
      ...base.page,
      issue,
      ...review,
      checks: toChecks(status?.ok ? status.data : null),
      canMerge: base.page.canTriage && open && styles.length > 0,
      mergeStyles: styles,
      defaultMergeStyle: preferred,
      deleteBranchAfterMerge: base.repo.default_delete_branch_after_merge ?? false,
      autoMerge: open ? scheduledAutoMerge(base.page.timeline) : null,
      behind: open && issue.head.exists && isBehind(pull),
      // In den Branch pushen darf, wer Schreibrecht hat, und bei einem Fork die Autorin (IsUserAllowedToUpdate)
      canUpdate: open && !base.page.archived && (base.page.canTriage || author),
      updateStyles: update.styles,
      defaultUpdateStyle: update.preferred,
    };
  });

/**
 * Der Diff eines Pull Requests zwischen Merge-Basis und Kopf. Über 8 MB zählen die Zahlen des Pull Requests, weil die
 * Liste der Dateien begrenzt sein kann.
 */
export const getPullFiles = createServerFn({ method: "GET" })
  .validator(pullSchema)
  .handler(async ({ data }): Promise<PullFiles> => {
    const path = { owner: data.owner, repo: data.repo, index: data.number };
    const pull = unwrap(await call(() => forgejo().GET("/repos/{owner}/{repo}/pulls/{index}", { params: { path } })));
    const headSha = pull.head?.sha ?? "";
    const diff = await loadDiff({ owner: data.owner, repo: data.repo, pull: data.number }, headSha);
    const stats = diff.truncated
      ? { additions: pull.additions ?? 0, deletions: pull.deletions ?? 0, files: pull.changed_files ?? 0 }
      : diff.stats;
    return { ...diff, stats, headSha };
  });

export const PULL_COMMITS_PER_PAGE = 50;

/** Commits eines Pull Requests, älteste zuerst wie in Forgejo */
export const getPullCommits = createServerFn({ method: "GET" })
  .validator(pullSchema.extend({ page: z.number().int().min(1).max(10_000).default(1) }))
  .handler(async ({ data }): Promise<Page<CommitSummary>> => {
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/commits", {
        params: {
          path: { owner: data.owner, repo: data.repo, index: data.number },
          query: { page: data.page, limit: PULL_COMMITS_PER_PAGE, files: false, verification: false },
        },
      }),
    );
    const { data: commits, total } = unwrapPage(result);
    return { items: commits.map(toCommitSummary), total, page: data.page, limit: PULL_COMMITS_PER_PAGE };
  });
