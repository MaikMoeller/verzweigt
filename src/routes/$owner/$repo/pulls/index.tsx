import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { GitPullRequestCreate, ListFilter } from "lucide-react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { activeFilters } from "~/components/IssueBits.tsx";
import { IssueList } from "~/components/IssueList.tsx";
import { IssueListTools } from "~/components/IssueListTools.tsx";
import { IssuesBrowser } from "~/components/IssuesBrowser.tsx";
import { PullQuickFilters } from "~/components/pull/PullQuickFilters.tsx";
import { PullRowStatus } from "~/components/pull/PullRowStatus.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { PULL_SEARCH_DEFAULTS, type PullSearch, pullSearchSchema, toIssueFilters } from "~/lib/issue-search.ts";
import { matchesPullFilter } from "~/lib/pull-filters.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { pullListQuery, repoQuery, viewerQuery } from "~/queries/index.ts";

/** Die Filter für listPulls; die Schnellfilter wirken im Browser auf die geladene Seite */
const listFilters = (search: PullSearch) => {
  const { type: _, ...filters } = toIssueFilters(search, "pulls");
  return filters;
};

export const Route = createFileRoute("/$owner/$repo/pulls/")({
  validateSearch: pullSearchSchema,
  search: { middlewares: [stripSearchParams(PULL_SEARCH_DEFAULTS)] },
  loaderDeps: ({ search }) => listFilters(search),
  loader: ({ context, params, deps }) => context.queryClient.ensureQueryData(pullListQuery({ ...params, ...deps })),
  head: ({ params }) => pageTitle(m.repo_tab_pulls(), `${params.owner}/${params.repo}`),
  component: PullsPage,
});

/**
 * Pull Requests eines Repos mit Prüfungen, Konflikt, Entwurf, Reviews und Größe je Zeile, dazu die Schnellfilter
 * „bereit“, „kaputt“ und „wartet auf mich“ über offenen Pull Requests; „Neuer Pull Request“ führt zum Vergleich.
 */
function PullsPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(pullListQuery({ ...params, ...listFilters(search) }));
  const { data: viewer } = useQuery(viewerQuery());
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const go = (next: Partial<typeof search>) => navigate({ search: { ...search, ...next } });
  const signedIn = Boolean(viewer);
  // Ready und kaputt gibt es nur offen, „wartet auf mich“ nur angemeldet
  const filter = search.state !== "open" || (search.filter === "waiting" && !signedIn) ? ("" as const) : search.filter;
  const visible = data.items.filter((pull) => matchesPullFilter(pull, filter));
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="sr-only">{m.repo_tab_pulls()}</h2>
      {viewer && !repo.archived && !repo.empty ? (
        <div className="flex justify-end">
          <Link
            to="/$owner/$repo/compare/$"
            params={{ ...params, _splat: "" }}
            className={buttonVariants({ size: "sm" })}
          >
            <GitPullRequestCreate aria-hidden="true" />
            {m.pull_new()}
          </Link>
        </div>
      ) : null}
      <IssuesBrowser
        data={data}
        counts={data.counts}
        search={search}
        toolbar={<IssueListTools repoKey={params} search={search} viewer={viewer?.login} go={go} />}
        go={(next) => go({ ...next, filter: next.state ? "" : search.filter })}
        filters={activeFilters(search, go)}
        pulls
        quickFilters={
          search.state === "open" && data.items.length > 0 ? (
            <PullQuickFilters
              pulls={data.items}
              active={filter}
              signedIn={signedIn}
              select={(next) => go({ filter: next })}
            />
          ) : null
        }
        list={
          <IssueList
            issues={visible}
            pulls
            status={(pull) => <PullRowStatus pull={pull} />}
            empty={
              filter && data.items.length > 0 ? (
                <EmptyState
                  icon={<ListFilter aria-hidden="true" />}
                  title={m.pulls_filter_empty()}
                  text={m.pulls_filter_empty_text()}
                />
              ) : undefined
            }
          />
        }
        linkPage={(page) => ({ to: "/$owner/$repo/pulls", params, search: { ...search, page } })}
      />
    </div>
  );
}
