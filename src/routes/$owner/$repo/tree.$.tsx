import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileList } from "~/components/FileList.tsx";
import { PathHeader } from "~/components/PathHeader.tsx";
import { canEditFiles } from "~/lib/file-edit.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { repoQuery, treeQuery } from "~/queries/index.ts";

/** Ordner: /owner/repo/tree/<ref>/<pfad>; Ref und Pfad trennt der Server (src/lib/paths.ts) */
export const Route = createFileRoute("/$owner/$repo/tree/$")({
  loader: async ({ context, params }) => {
    const tree = await context.queryClient.ensureQueryData(treeQuery({ ...params, splat: params._splat ?? "" }));
    return { title: tree.path || tree.ref.ref };
  },
  head: ({ loaderData, params }) =>
    pageTitle(loaderData?.title, loaderData ? `${params.owner}/${params.repo}` : undefined),
  component: TreePage,
});

function TreePage() {
  const params = Route.useParams();
  const { data: tree } = useSuspenseQuery(treeQuery({ ...params, splat: params._splat ?? "" }));
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <PathHeader
        owner={params.owner}
        repo={params.repo}
        gitRef={tree.ref}
        path={tree.path}
        kind="tree"
        canEdit={canEditFiles(repo)}
      />
      <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={m.files()}>
        <FileList
          owner={params.owner}
          repo={params.repo}
          gitRef={tree.ref.ref}
          path={tree.path}
          entries={tree.entries}
        />
      </section>
    </div>
  );
}
