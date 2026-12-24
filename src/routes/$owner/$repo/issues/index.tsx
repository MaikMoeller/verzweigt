import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { Milestone as MilestoneIcon, Pin, Plus, Tag } from "lucide-react";
import { activeFilters } from "~/components/IssueBits.tsx";
import { IssueList } from "~/components/IssueList.tsx";
import { IssueListTools } from "~/components/IssueListTools.tsx";
import { IssuesBrowser } from "~/components/IssuesBrowser.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { ISSUE_SEARCH_DEFAULTS, issueSearchSchema, toIssueFilters } from "~/lib/issue-search.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { issuesQuery, pinnedIssuesQuery, repoQuery, viewerQuery } from "~/queries/index.ts";

export const Route = createFileRoute("/$owner/$repo/issues/")({
  validateSearch: issueSearchSchema,
  search: { middlewares: [stripSearchParams(ISSUE_SEARCH_DEFAULTS)] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(issuesQuery({ ...params, ...toIssueFilters(deps, "issues") })),
      context.queryClient.ensureQueryData(pinnedIssuesQuery(params)),
    ]),
  head: ({ params }) => pageTitle(m.repo_tab_issues(), `${params.owner}/${params.repo}`),
  component: IssuesPage,
});

function IssuesPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(issuesQuery({ ...params, ...toIssueFilters(search, "issues") }));
  const { data: pinned } = useSuspenseQuery(pinnedIssuesQuery(params));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const go = (next: Partial<typeof search>) => navigate({ search: { ...search, ...next } });
  const filters = activeFilters(search, go);
  // Wer sucht, filtert oder blättert, will die Treffer sehen
  const showPinned = pinned.length > 0 && filters.length === 0 && !search.q && search.page === 1;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/$owner/$repo/milestones"
          params={params}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <MilestoneIcon aria-hidden="true" />
          {m.milestones_title()}
        </Link>
        <Link to="/$owner/$repo/labels" params={params} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Tag aria-hidden="true" />
          {m.labels_title()}
        </Link>
        <span className="flex-1" />
        {viewer && !repo.archived ? (
          <Link to="/$owner/$repo/issues/new" params={params} className={buttonVariants({ size: "sm" })}>
            <Plus aria-hidden="true" />
            {m.issue_new()}
          </Link>
        ) : null}
      </div>
      {showPinned ? (
        <section aria-labelledby="pinned-issues" className="overflow-hidden rounded-xl border border-border bg-surface">
          <h2 id="pinned-issues" className="flex items-center gap-2 border-b border-border px-4 py-2.5 font-medium">
            <Pin aria-hidden="true" className="size-4 text-muted-foreground" />
            {m.issues_pinned()}
          </h2>
          <IssueList issues={pinned} />
        </section>
      ) : null}
      <IssuesBrowser
        data={data}
        counts={data.counts}
        search={search}
        toolbar={<IssueListTools repoKey={params} search={search} viewer={viewer?.login} go={go} />}
        go={go}
        filters={filters}
        linkPage={(page) => ({ to: "/$owner/$repo/issues", params, search: { ...search, page } })}
      />
    </div>
  );
}
