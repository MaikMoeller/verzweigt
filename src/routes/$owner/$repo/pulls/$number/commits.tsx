import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { CommitList } from "~/components/CommitList.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pullCommitsQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ page: pageNumber });

export const Route = createFileRoute("/$owner/$repo/pulls/$number/commits")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) =>
    context.queryClient.ensureQueryData(
      pullCommitsQuery({ ...params, number: toIssueNumber(params.number) ?? 0, page: deps.page }),
    ),
  component: PullCommits,
});

function PullCommits() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  const number = toIssueNumber(params.number) ?? 0;
  const { data } = useSuspenseQuery(pullCommitsQuery({ ...params, number, page }));
  return (
    <div className="flex flex-col gap-4">
      <CommitList owner={params.owner} repo={params.repo} commits={data.items} />
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(next) => ({ to: "/$owner/$repo/pulls/$number/commits", params, search: { page: next } })}
      />
    </div>
  );
}
