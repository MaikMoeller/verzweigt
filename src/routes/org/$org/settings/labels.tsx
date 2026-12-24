import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Labels } from "~/components/labels/Labels.tsx";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { labelsQuery } from "~/queries/index.ts";
import { requireOrgOwner } from "~/queries/require-viewer.ts";

/** Labels der Organisation, wie /org/{org}/settings/labels in Forgejo nur für Owner (reqOrgOwnership) */
export const Route = createFileRoute("/org/$org/settings/labels")({
  loader: async ({ context, params }) => {
    await requireOrgOwner(context.queryClient, params.org);
    await context.queryClient.ensureQueryData(labelsQuery({ kind: "org", org: params.org }));
  },
  head: ({ params }) => pageTitle(m.labels_title(), params.org),
  component: OrgLabelsPage,
});

function OrgLabelsPage() {
  const { org } = Route.useParams();
  const scope = { kind: "org", org } as const;
  const { data: labels } = useSuspenseQuery(labelsQuery(scope));
  return <Labels scope={scope} labels={labels} canWrite />;
}
