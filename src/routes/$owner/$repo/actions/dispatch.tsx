import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { DispatchForm } from "~/components/actions/DispatchForm.tsx";
import { EmptyState } from "~/components/EmptyState.tsx";
import { SelectField } from "~/components/ui/field.tsx";
import { optionalText, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { dispatchWorkflowsQuery, repoQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ workflow: optionalText({ max: 255 }) });

/**
 * Einen Workflow von Hand starten (workflow_dispatch). Forgejo hat dafür keine eigene Seite, das Formular steht dort
 * über der Liste der Läufe eines Workflows (templates/repo/actions/dispatch.tmpl).
 */
export const Route = createFileRoute("/$owner/$repo/actions/dispatch")({
  validateSearch: searchSchema,
  loader: async ({ context, params }) => {
    const repo = await context.queryClient.ensureQueryData(repoQuery(params));
    if (repo.canPush && !repo.archived) await context.queryClient.ensureQueryData(dispatchWorkflowsQuery(params));
  },
  head: ({ params }) => pageTitle(m.actions_dispatch(), `${params.owner}/${params.repo}`),
  component: DispatchPage,
});

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <section className="rounded-xl border border-border bg-surface">
      <EmptyState icon={<Play aria-hidden="true" />} title={title} text={text} />
    </section>
  );
}

function DispatchPage() {
  const params = Route.useParams();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{m.actions_dispatch()}</h2>
        <p className="text-muted-foreground">{m.actions_dispatch_text()}</p>
      </div>
      {repo.canPush && !repo.archived ? (
        <DispatchBody defaultBranch={repo.defaultBranch} />
      ) : (
        <Notice title={m.actions_dispatch_denied_title()} text={m.actions_dispatch_denied_text()} />
      )}
    </div>
  );
}

function DispatchBody({ defaultBranch }: { defaultBranch: string }) {
  const params = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: workflows } = useSuspenseQuery(dispatchWorkflowsQuery(params));
  const workflow = workflows.find((entry) => entry.file === search.workflow) ?? workflows[0];
  if (!workflow) return <Notice title={m.actions_dispatch_none_title()} text={m.actions_dispatch_none_text()} />;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="border-b border-border p-4">
        <SelectField
          label={m.actions_filter_workflow()}
          value={workflow.file}
          onChange={(event) => navigate({ search: { workflow: event.target.value }, replace: true })}
        >
          {workflows.map((entry) => (
            <option key={entry.file} value={entry.file}>
              {entry.name ? `${entry.name} (${entry.file})` : entry.file}
            </option>
          ))}
        </SelectField>
      </div>
      <DispatchForm key={workflow.file} repoKey={params} workflow={workflow} defaultBranch={defaultBranch} />
    </section>
  );
}
