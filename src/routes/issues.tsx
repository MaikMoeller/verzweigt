import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { IssuesBrowser } from "~/components/IssuesBrowser.tsx";
import { segmentClass } from "~/components/ui/segmented.ts";
import { oneOf, pageNumber, searchParams, text } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { myIssuesQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";
import { MY_ISSUE_FILTERS } from "~/server/fns/issues.ts";

const searchSchema = searchParams({
  filter: oneOf(MY_ISSUE_FILTERS, "created"),
  state: oneOf(["open", "closed"], "open"),
  q: text(),
  page: pageNumber,
});

const DEFAULTS = { filter: "created" as const, state: "open" as const, q: "", page: 1 };

const FILTER_LABELS = {
  created: () => m.my_issues_created(),
  assigned: () => m.my_issues_assigned(),
  mentioned: () => m.my_issues_mentioned(),
};

/** Issues aller Repos, die die angemeldete Person eröffnet hat, die ihr zugewiesen sind oder sie erwähnen */
export const Route = createFileRoute("/issues")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams(DEFAULTS)] },
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(myIssuesQuery(deps)),
  head: () => pageTitle(m.nav_issues()),
  component: MyIssuesPage,
});

function MyIssuesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(myIssuesQuery(search));
  const go = (next: Partial<typeof search>) => navigate({ search: { ...search, ...next } });
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{m.nav_issues()}</h1>
      </div>
      <nav aria-label={m.nav_issues()} className="flex flex-wrap gap-1">
        {MY_ISSUE_FILTERS.map((filter) => (
          <Link
            key={filter}
            to="/issues"
            search={{ ...search, filter, page: 1 }}
            aria-current={search.filter === filter ? "page" : undefined}
            className={segmentClass(search.filter === filter)}
          >
            {FILTER_LABELS[filter]()}
          </Link>
        ))}
      </nav>
      <IssuesBrowser
        data={data}
        search={search}
        go={go}
        showRepo
        linkPage={(page) => ({ to: "/issues", search: { ...search, page } })}
      />
    </div>
  );
}
