import type { ManagedLabel } from "../lib/labels.ts";
import type { IssuePage } from "../lib/types.ts";
import { currentSession } from "./auth/session.ts";
import { loadDependencies } from "./dependencies.ts";
import { unwrap } from "./fns/shared.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { toIssue, toMilestone, toTimeline } from "./issues.ts";
import { loadLabels } from "./label-list.ts";
import { pickableLabels } from "./labels.ts";
import { renderMarkdown } from "./markdown.ts";
import { renderItems } from "./render-timeline.ts";

/** Höchstens so viele Einträge der Timeline; längere Issues zeigen den Rest in Forgejo */
const TIMELINE_LIMIT = 200;

type RepoResponse = components["schemas"]["Repository"];

/** Gehört das Repo einer Person, antwortet Forgejo für die Organisation mit 404 und es bleiben die Labels des Repos */
async function loadRepoAndOrgLabels(owner: string, repo: string): Promise<ManagedLabel[]> {
  const lists = await Promise.all([loadLabels({ kind: "repo", owner, repo }), loadLabels({ kind: "org", org: owner })]);
  return lists.flatMap((list) => (list.ok ? list.data : []));
}

/**
 * Was Issue und Pull Request gemeinsam haben: Text, Timeline, Rechte und die Auswahl für die Seitenleiste. Pull
 * Requests sind in Forgejo Issues mit Anhang; dieselben Endpunkte liefern ihren Text und ihre Timeline.
 */
export async function loadIssuePage(
  owner: string,
  repo: string,
  number: number,
): Promise<{ page: IssuePage; repo: RepoResponse; signedIn: boolean }> {
  const path = { owner, repo };
  const issuePath = { ...path, index: number };
  const [issueResult, timelineResult, repoResult, session, dependencies] = await Promise.all([
    call(() => forgejo().GET("/repos/{owner}/{repo}/issues/{index}", { params: { path: issuePath } })),
    call(() =>
      forgejo().GET("/repos/{owner}/{repo}/issues/{index}/timeline", {
        params: { path: issuePath, query: { limit: TIMELINE_LIMIT } },
      }),
    ),
    call(() => forgejo().GET("/repos/{owner}/{repo}", { params: { path } })),
    currentSession(),
    loadDependencies(owner, repo, number),
  ]);
  const apiIssue = unwrap(issueResult);
  const apiRepo = unwrap(repoResult);
  // Archivierte Repos sind schreibgeschützt (mustNotBeArchived in routers/api/v1/api.go), auch mit push-Recht
  const archived = apiRepo.archived ?? false;
  const canTriage = (apiRepo.permissions?.push ?? false) && !archived;
  const canPin = (apiRepo.permissions?.admin ?? false) && !archived;
  const [labels, milestones, body, timeline] = await Promise.all([
    canTriage ? loadRepoAndOrgLabels(owner, repo) : [],
    canTriage
      ? call(() =>
          forgejo().GET("/repos/{owner}/{repo}/milestones", {
            params: { path, query: { state: "open", limit: 100 } },
          }),
        )
      : Promise.resolve(null),
    apiIssue.body ? renderMarkdown(apiIssue.body, path) : Promise.resolve(null),
    renderItems(toTimeline(unwrap(timelineResult)), owner, repo),
  ]);
  const issue = { ...toIssue(apiIssue), bodyHtml: body?.ok ? body.data : "" };
  const page: IssuePage = {
    issue,
    timeline,
    labels: pickableLabels(
      labels,
      issue.labels.map((label) => label.id),
    ),
    milestones: milestones?.ok ? milestones.data.map(toMilestone) : [],
    dependencies,
    archived,
    canTriage,
    canPin,
    canComment: session !== null && !archived && (!issue.locked || canTriage),
  };
  return { page, repo: apiRepo, signedIn: session !== null };
}
