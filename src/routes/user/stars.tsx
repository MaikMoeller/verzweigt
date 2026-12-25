import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate, stripSearchParams } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { lastPageOf, Pagination } from "~/components/Pagination.tsx";
import { RepoList } from "~/components/RepoList.tsx";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { requireViewer } from "~/queries/require-viewer.ts";
import { starredQuery } from "~/queries/stars.ts";

const searchSchema = searchParams({ page: pageNumber });

/** Repos mit einem Stern der angemeldeten Person; unter /user, weil Forgejo diesen Namen nie als Login vergibt */
export const Route = createFileRoute("/user/stars")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(starredQuery(deps)),
  head: () => pageTitle(m.nav_stars()),
  component: StarsPage,
});

function StarsPage() {
  const search = Route.useSearch();
  const { data, isFetching } = useSuspenseQuery(starredQuery(search));
  // Der letzte Stern der Seite ist weg: zur letzten Seite, die noch welche hat (wie bei den Meilensteinen)
  const lastPage = lastPageOf(data);
  if (!isFetching && search.page > lastPage) return <Navigate to="/user/stars" search={{ page: lastPage }} replace />;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h1 className="text-xl font-semibold">{m.nav_stars()}</h1>
      <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={m.nav_stars()}>
        {data.items.length === 0 ? (
          <EmptyState icon={<Star aria-hidden="true" />} title={m.stars_empty()} text={m.stars_empty_text()} />
        ) : (
          <RepoList repos={data.items} />
        )}
      </section>
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(page) => ({ to: "/user/stars", search: { page } })}
      />
    </div>
  );
}
