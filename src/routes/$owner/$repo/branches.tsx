import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { GitBranchPlus } from "lucide-react";
import { useState } from "react";
import { BranchList } from "~/components/branches/BranchList.tsx";
import { NewBranchForm } from "~/components/branches/NewBranchForm.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { Button } from "~/components/ui/button.tsx";
import { pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { branchesQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ page: pageNumber });

export const Route = createFileRoute("/$owner/$repo/branches")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ context, params, deps }) =>
    context.queryClient.ensureQueryData(branchesQuery({ ...params, page: deps.page })),
  head: ({ params }) => pageTitle(m.ref_branches(), `${params.owner}/${params.repo}`),
  component: BranchesPage,
});

/**
 * Branches des Repos; wer schreiben darf, legt Branches an und löscht sie. Archivierte Repos und Mirrors lehnt Forgejo
 * ab (mustNotBeArchived und IsMirror in routers/api/v1/repo/branch.go), dort gibt es die Knöpfe nicht.
 */
function BranchesPage() {
  const params = Route.useParams();
  const { page } = Route.useSearch();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const { data } = useSuspenseQuery(branchesQuery({ ...params, page }));
  const [adding, setAdding] = useState(false);
  const canWrite = repo.canPush && !repo.archived && !repo.mirror;
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{m.ref_branches()}</h2>
        {canWrite && !adding && !repo.empty ? (
          <Button size="sm" className="ml-auto" onClick={() => setAdding(true)}>
            <GitBranchPlus aria-hidden="true" />
            {m.branch_new()}
          </Button>
        ) : null}
      </div>
      <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={m.ref_branches()}>
        {adding ? (
          <NewBranchForm repoKey={params} defaultBranch={repo.defaultBranch} onClose={() => setAdding(false)} />
        ) : null}
        <BranchList repoKey={params} rows={data.items} canWrite={canWrite} defaultBranch={repo.defaultBranch} />
      </section>
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(next) => ({ to: "/$owner/$repo/branches", params, search: { page: next } })}
      />
    </div>
  );
}
