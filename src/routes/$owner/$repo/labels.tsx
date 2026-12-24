import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Labels } from "~/components/labels/Labels.tsx";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { labelsQuery, repoQuery } from "~/queries/index.ts";

/**
 * Labels des Repos, wie /{owner}/{repo}/labels in Forgejo. Alle sehen sie; wer schreiben darf, legt welche an,
 * bearbeitet und löscht sie (reqRepoWriter in routers/api/v1/api.go, archivierte Repos lehnt Forgejo ab).
 */
export const Route = createFileRoute("/$owner/$repo/labels")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(labelsQuery({ kind: "repo", owner: params.owner, repo: params.repo })),
  head: ({ params }) => pageTitle(m.labels_title(), `${params.owner}/${params.repo}`),
  component: LabelsPage,
});

function LabelsPage() {
  const params = Route.useParams();
  const scope = { kind: "repo", owner: params.owner, repo: params.repo } as const;
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  const { data: labels } = useSuspenseQuery(labelsQuery(scope));
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <Labels scope={scope} labels={labels} canWrite={repo.canPush && !repo.archived} />
    </div>
  );
}
