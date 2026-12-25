import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { Package, Plus } from "lucide-react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { ReleaseCard } from "~/components/releases/ReleaseCard.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { releasesQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ page: pageNumber });

export const Route = createFileRoute("/$owner/$repo/releases/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, params, deps }) =>
    context.queryClient.ensureQueryData(releasesQuery({ ...params, page: deps.page })),
  head: ({ params }) => pageTitle(m.repo_tab_releases(), `${params.owner}/${params.repo}`),
  component: ReleasesPage,
});

/**
 * Releases des Repos, neueste zuerst. Wer schreiben darf, legt welche an, bearbeitet und löscht sie; archivierte Repos
 * lehnt Forgejo ab (createTag prüft MustNotBeArchived, services/release/release.go), leere auch („repo is empty“).
 */
function ReleasesPage() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const { data } = useSuspenseQuery(releasesQuery({ ...params, page }));
  const canWrite = repo.canPush && !repo.archived;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      {canWrite && !repo.empty ? (
        <div className="flex justify-end">
          <Link to="/$owner/$repo/releases/new" params={params} className={buttonVariants({ size: "sm" })}>
            <Plus aria-hidden="true" />
            {m.release_new()}
          </Link>
        </div>
      ) : null}
      {data.items.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState icon={<Package aria-hidden="true" />} title={m.releases_empty()} />
        </div>
      ) : (
        data.items.map((release) => (
          <ReleaseCard key={release.id} repoKey={params} release={release} canWrite={canWrite} />
        ))
      )}
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(next) => ({ to: "/$owner/$repo/releases", params, search: { page: next } })}
      />
    </div>
  );
}
