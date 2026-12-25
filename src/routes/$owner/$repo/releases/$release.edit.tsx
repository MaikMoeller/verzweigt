import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { EditReleaseForm } from "~/components/releases/EditReleaseForm.tsx";
import { ReleaseAssets } from "~/components/releases/ReleaseAssets.tsx";
import { optionalFlag, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { releaseQuery, repoQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

const searchSchema = searchParams({ created: optionalFlag });

const releaseId = (value: string) => (/^[1-9]\d{0,15}$/.test(value) ? Number(value) : null);

/**
 * Ein Release bearbeiten und seine Anhänge verwalten; nach dem Anlegen landet man hier (`created`). Forgejo hat die
 * Seite unter /releases/edit/{tag} (routers/web/web.go).
 */
export const Route = createFileRoute("/$owner/$repo/releases/$release/edit")({
  validateSearch: searchSchema,
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loader: async ({ context, params }) => {
    const id = releaseId(params.release);
    if (id === null) throw notFound();
    const release = await context.queryClient.ensureQueryData(releaseQuery({ ...params, id }));
    return { title: release.name || release.tag };
  },
  head: ({ params, loaderData }) =>
    pageTitle(m.release_edit_named({ name: loaderData?.title ?? "" }), `${params.owner}/${params.repo}`),
  component: EditReleasePage,
});

function EditReleasePage() {
  const params = Route.useParams();
  const { created } = Route.useSearch();
  const repoKey = { owner: params.owner, repo: params.repo };
  const { data: repo } = useSuspenseQuery(repoQuery(repoKey));
  const { data: release } = useSuspenseQuery(releaseQuery({ ...repoKey, id: Number(params.release) }));
  const canWrite = repo.canPush && !repo.archived;
  return (
    <div className="flex max-w-4xl flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="text-lg font-semibold">{m.release_edit_named({ name: release.name || release.tag })}</h2>
      {!canWrite ? (
        <section className="rounded-xl border border-border bg-surface">
          <EmptyState
            icon={<Package aria-hidden="true" />}
            title={m.release_denied_title()}
            text={m.release_denied_text()}
          />
        </section>
      ) : (
        <>
          {created ? (
            <p role="status" className="text-muted-foreground">
              {m.release_created()}
            </p>
          ) : null}
          <EditReleaseForm key={release.id} repoKey={repoKey} release={release} />
          <ReleaseAssets repoKey={repoKey} release={release} />
        </>
      )}
    </div>
  );
}
