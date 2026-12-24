import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { GitPullRequestCreate, ListFilter } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { activeFilters } from "~/components/IssueBits.tsx";
import { IssueList } from "~/components/IssueList.tsx";
import { IssueListTools } from "~/components/IssueListTools.tsx";
import { IssuesBrowser } from "~/components/IssuesBrowser.tsx";
import { ListSkeleton } from "~/components/PageSkeleton.tsx";
import { PullQuickFilters } from "~/components/pull/PullQuickFilters.tsx";
import { PullRowStatus } from "~/components/pull/PullRowStatus.tsx";
import { SignalsError } from "~/components/pull/SignalsError.tsx";
import { usePullSignals } from "~/components/pull/use-pull-signals.ts";
import { buttonVariants } from "~/components/ui/button.tsx";
import { PULL_SEARCH_DEFAULTS, type PullSearch, pullSearchSchema, toIssueFilters } from "~/lib/issue-search.ts";
import { matchesPullFilter } from "~/lib/pull-filters.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { repoQuery, viewerQuery } from "~/queries/index.ts";
import { pullListQuery } from "~/queries/pull-list.ts";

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
 * Prüfungen und Reviews kommen nach der Liste; Schnellfilter warten darauf.
 */
function PullsPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(pullListQuery({ ...params, ...listFilters(search) }));
  const { pulls, state, retry } = usePullSignals(params, data);
  const { data: viewer } = useQuery(viewerQuery());
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const go = (next: Partial<typeof search>) => navigate({ search: { ...search, ...next } });
  const signedIn = Boolean(viewer);
  // Bereit und kaputt gibt es nur offen und mit Prüfungen, „wartet auf mich“ nur angemeldet
  const filter =
    search.state !== "open" || state === "error" || (search.filter === "waiting" && !signedIn)
      ? ("" as const)
      : search.filter;
  const visible = pulls.filter((pull) => matchesPullFilter(pull, filter));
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
          state === "error" ? (
            <SignalsError retry={retry} />
          ) : search.state === "open" && data.items.length > 0 ? (
            <PullQuickFilters
              pulls={pulls}
              active={filter}
              signedIn={signedIn}
              loading={state === "loading"}
              select={(next) => go({ filter: next })}
            />
          ) : null
        }
        list={
          <PullListArea loading={state === "loading"}>
            {filter && state === "loading" ? (
              <ListSkeleton rows={4} />
            ) : (
              <IssueList
                issues={visible}
                pulls
                status={(pull) => <PullRowStatus pull={pull} signals={state} />}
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
            )}
          </PullListArea>
        }
        linkPage={(page) => ({ to: "/$owner/$repo/pulls", params, search: { ...search, page } })}
      />
    </div>
  );
}

/** Sagt Screenreadern an, dass Prüfungen und Reviews noch laden */
function PullListArea({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <div aria-busy={loading}>
      <p role="status" className="sr-only">
        {loading ? m.pulls_signals_loading() : ""}
      </p>
      {children}
    </div>
  );
}
