import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { Breadcrumbs } from "~/components/Breadcrumbs.tsx";
import { CommitList } from "~/components/CommitList.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { RefPicker } from "~/components/RefPicker.tsx";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { commitsQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ page: pageNumber });

/** Verlauf: /owner/repo/commits/<ref>[/<pfad>]?page=2; ohne Ref der Standard-Branch */
export const Route = createFileRoute("/$owner/$repo/commits/$")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ context, params, deps }) => {
    const repo = await context.queryClient.ensureQueryData(repoQuery(params));
    const splat = params._splat || repo.defaultBranch;
    await context.queryClient.ensureQueryData(commitsQuery({ ...params, splat, page: deps.page }));
  },
  head: ({ params }) => pageTitle(m.repo_tab_commits(), `${params.owner}/${params.repo}`),
  component: CommitsPage,
});

function CommitsPage() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const splat = params._splat || repo.defaultBranch;
  const { data } = useSuspenseQuery(commitsQuery({ ...params, splat, page }));
  return (
    <div className="flex flex-col gap-2 px-2 pt-6 pb-12 md:px-5">
      <div className="flex flex-wrap items-center gap-3 px-4">
        <RefPicker owner={params.owner} repo={params.repo} current={data.ref} path={data.path} target="commits" />
        {data.path ? (
          <Breadcrumbs owner={params.owner} repo={params.repo} gitRef={data.ref.ref} path={data.path} />
        ) : null}
      </div>
      <CommitList owner={params.owner} repo={params.repo} commits={data.page.items} />
      <div className="px-4">
        <Pagination
          page={data.page.page}
          total={data.page.total}
          limit={data.page.limit}
          link={(next) => ({ to: "/$owner/$repo/commits/$", params, search: { page: next } })}
        />
      </div>
    </div>
  );
}
