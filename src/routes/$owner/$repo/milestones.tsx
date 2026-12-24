import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, stripSearchParams } from "@tanstack/react-router";
import { Milestone as MilestoneIcon, Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { EmptyState } from "~/components/EmptyState.tsx";
import { MilestoneForm } from "~/components/milestones/MilestoneForm.tsx";
import { MilestoneRow } from "~/components/milestones/MilestoneRow.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { Button } from "~/components/ui/button.tsx";
import { segmentClass } from "~/components/ui/segmented.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { milestonesQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = z.object({
  state: z.enum(["open", "closed"]).default("open").catch("open"),
  page: z.number().int().min(1).default(1).catch(1),
});

export const Route = createFileRoute("/$owner/$repo/milestones")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ state: "open", page: 1 })] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) => context.queryClient.ensureQueryData(milestonesQuery({ ...params, ...deps })),
  head: ({ params }) => pageTitle(m.milestones_title(), `${params.owner}/${params.repo}`),
  component: MilestonesPage,
});

/** Meilensteine des Repos; wer schreiben darf, legt sie an, bearbeitet, schließt und löscht sie */
function MilestonesPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const { data, isFetching } = useSuspenseQuery(milestonesQuery({ ...params, ...search }));
  // 0 legt einen neuen an, sonst die ID des Meilensteins, der gerade bearbeitet wird
  const [editing, setEditing] = useState<number | null>(null);
  const canWrite = repo.canPush && !repo.archived;
  // Nur das eigene Formular: Während des Speicherns kann schon ein anderes offen sein
  const close = (id: number) => setEditing((current) => (current === id ? null : current));
  // Der letzte Meilenstein der Seite ist geschlossen oder gelöscht: zur letzten Seite, die noch welche hat. Nicht mit
  // altem Stand aus dem Zwischenspeicher, die Seite kann inzwischen wieder welche haben.
  const lastPage = Math.max(1, Math.ceil(data.total / data.limit));
  if (!isFetching && search.page > lastPage)
    return <Navigate to="/$owner/$repo/milestones" params={params} search={{ ...search, page: lastPage }} replace />;
  const stateLink = (state: "open" | "closed") => (
    <Link
      to="/$owner/$repo/milestones"
      params={params}
      search={{ state, page: 1 }}
      aria-current={search.state === state ? "page" : undefined}
      className={segmentClass(search.state === state)}
    >
      {state === "open" ? m.issues_open() : m.issues_closed()}
    </Link>
  );
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{m.milestones_title()}</h2>
        {canWrite && editing !== 0 ? (
          <Button size="sm" className="ml-auto" onClick={() => setEditing(0)}>
            <Plus aria-hidden="true" />
            {m.milestone_new()}
          </Button>
        ) : null}
      </div>
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <nav aria-label={m.milestones_title()} className="flex gap-2 border-b border-border px-3 py-2.5">
          {stateLink("open")}
          {stateLink("closed")}
        </nav>
        {editing === 0 ? (
          <div className="border-b border-border">
            <MilestoneForm repoKey={params} milestone={null} onClose={() => close(0)} />
          </div>
        ) : null}
        {data.items.length === 0 ? (
          <EmptyState icon={<MilestoneIcon aria-hidden="true" />} title={m.milestones_empty()} />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {data.items.map((milestone) =>
              canWrite && editing === milestone.id ? (
                <li key={milestone.id}>
                  <MilestoneForm repoKey={params} milestone={milestone} onClose={() => close(milestone.id)} />
                </li>
              ) : (
                <MilestoneRow
                  key={milestone.id}
                  repoKey={params}
                  milestone={milestone}
                  onEdit={canWrite ? () => setEditing(milestone.id) : undefined}
                />
              ),
            )}
          </ul>
        )}
      </section>
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(page) => ({ to: "/$owner/$repo/milestones", params, search: { ...search, page } })}
      />
    </div>
  );
}
