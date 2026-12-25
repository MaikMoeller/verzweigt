import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate, stripSearchParams } from "@tanstack/react-router";
import { GitFork } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { ForkForm } from "~/components/forks/ForkForm.tsx";
import { lastPageOf, Pagination } from "~/components/Pagination.tsx";
import { RepoList } from "~/components/RepoList.tsx";
import { Button } from "~/components/ui/button.tsx";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { forksQuery } from "~/queries/forks.ts";
import { repoQuery, viewerQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ page: pageNumber });

export const Route = createFileRoute("/$owner/$repo/forks")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(forksQuery({ ...params, page: deps.page })),
      context.queryClient.ensureQueryData(viewerQuery()),
    ]),
  head: ({ params }) => pageTitle(m.forks_title(), `${params.owner}/${params.repo}`),
  component: ForksPage,
});

/** Forks des Repos; angemeldet legt „Neuer Fork“ einen an (ein leeres Repo bietet auch Forgejo nicht zum Forken an) */
function ForksPage() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { data, isFetching } = useSuspenseQuery(forksQuery({ ...params, page }));
  const [adding, setAdding] = useState(false);
  const canFork = viewer !== null && !repo.empty;
  const lastPage = lastPageOf(data);
  if (!isFetching && page > lastPage)
    return <Navigate to="/$owner/$repo/forks" params={params} search={{ page: lastPage }} replace />;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{m.forks_title()}</h2>
        {canFork && !adding ? (
          <Button size="sm" className="ml-auto" onClick={() => setAdding(true)}>
            <GitFork aria-hidden="true" />
            {m.fork_new()}
          </Button>
        ) : null}
      </div>
      <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={m.forks_title()}>
        {adding ? (
          // Nach der URL: Bei einem anderen Repo beginnt das Formular neu, nach dem Umbenennen bleibt seine Meldung
          <ForkForm
            key={`${params.owner}/${params.repo}`}
            repoKey={{ owner: repo.owner, repo: repo.name }}
            onClose={() => setAdding(false)}
          />
        ) : null}
        {data.items.length === 0 ? (
          <EmptyState icon={<GitFork aria-hidden="true" />} title={m.forks_empty()} />
        ) : (
          <RepoList repos={data.items} />
        )}
      </section>
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(next) => ({ to: "/$owner/$repo/forks", params, search: { page: next } })}
      />
    </div>
  );
}
