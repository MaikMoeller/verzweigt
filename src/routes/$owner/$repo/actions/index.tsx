import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { Play, Workflow } from "lucide-react";
import { useId } from "react";
import { statusLabel } from "~/components/actions/ActionBits.tsx";
import { RunList } from "~/components/actions/RunList.tsx";
import { EmptyState } from "~/components/EmptyState.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { RUN_STATUSES, type RunStatus } from "~/lib/action-types.ts";
import { optionalOneOf, optionalText, pageNumber, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { actionRunsQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = searchParams({
  status: optionalOneOf(RUN_STATUSES),
  workflow: optionalText({ max: 255 }),
  page: pageNumber,
});

/** Forgejo filtert im UI nicht nach „unbekannt“ (dort heißt 0 „alle“); Verzweigt bietet es auch nicht an */
const STATUS_OPTIONS = RUN_STATUSES.filter((status) => status !== "unknown");

export const Route = createFileRoute("/$owner/$repo/actions/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) => context.queryClient.ensureQueryData(actionRunsQuery({ ...params, ...deps })),
  head: ({ params }) => pageTitle(m.repo_tab_actions(), `${params.owner}/${params.repo}`),
  component: ActionsPage,
});

const SELECT =
  "h-8 rounded-md border border-border bg-surface px-2 text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Läufe von Forgejo Actions, gefiltert nach Workflow und Zustand; mit Schreibrecht ein Workflow von Hand starten */
function ActionsPage() {
  const params = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(actionRunsQuery({ ...params, ...search }));
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const statusId = useId();
  const workflowId = useId();
  const go = (next: Partial<typeof search>) => navigate({ search: { ...search, ...next, page: 1 } });
  const workflows =
    search.workflow && !data.workflows.includes(search.workflow)
      ? [...data.workflows, search.workflow]
      : data.workflows;
  const filtered = Boolean(search.status || search.workflow);
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="sr-only">{m.repo_tab_actions()}</h2>
      <div className="flex flex-col">
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2.5 text-[13px]">
            <label htmlFor={workflowId} className="text-muted-foreground">
              {m.actions_filter_workflow()}
            </label>
            <select
              id={workflowId}
              value={search.workflow ?? ""}
              onChange={(event) => go({ workflow: event.target.value || undefined })}
              className={SELECT}
            >
              <option value="">{m.actions_filter_all_workflows()}</option>
              {workflows.map((workflow) => (
                <option key={workflow} value={workflow}>
                  {workflow}
                </option>
              ))}
            </select>
            <label htmlFor={statusId} className="text-muted-foreground">
              {m.actions_filter_status()}
            </label>
            <select
              id={statusId}
              value={search.status ?? ""}
              onChange={(event) => go({ status: (event.target.value || undefined) as RunStatus | undefined })}
              className={SELECT}
            >
              <option value="">{m.actions_filter_all_statuses()}</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
            {repo.canPush && !repo.archived ? (
              <Link
                to="/$owner/$repo/actions/dispatch"
                params={params}
                search={{ workflow: search.workflow }}
                className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}
              >
                <Play aria-hidden="true" />
                {m.actions_dispatch()}
              </Link>
            ) : null}
          </div>
          {data.items.length > 0 ? (
            <RunList owner={params.owner} repo={params.repo} runs={data.items} />
          ) : (
            <EmptyState
              icon={<Workflow aria-hidden="true" />}
              title={m.actions_empty_title()}
              text={filtered ? m.actions_empty_filtered() : m.actions_empty_text()}
            />
          )}
        </section>
        <Pagination
          page={data.page}
          total={data.total}
          limit={data.limit}
          link={(page) => ({ to: "/$owner/$repo/actions", params, search: { ...search, page } })}
        />
      </div>
    </div>
  );
}
