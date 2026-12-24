import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { FileEditor } from "~/components/files/FileEditor.tsx";
import { canEditFiles } from "~/lib/file-edit.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { newFileTargetQuery } from "~/queries/file-edit.ts";
import { refsQuery, repoQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

/** Neue Datei: /owner/repo/new/<branch>/<ordner> (in Forgejo /_new/…, routers/web/web.go) */
export const Route = createFileRoute("/$owner/$repo/new/$")({
  // Nur angemeldet; sonst zur Anmeldung und danach wieder hierher
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loader: async ({ context, params }) => {
    const repo = await context.queryClient.ensureQueryData(repoQuery(params));
    if (!canEditFiles(repo)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(newFileTargetQuery({ ...params, splat: params._splat ?? "" })),
      context.queryClient.ensureQueryData(refsQuery(params)),
    ]);
  },
  head: ({ params }) => pageTitle(m.file_new(), `${params.owner}/${params.repo}`),
  component: NewFilePage,
});

function NewFilePage() {
  const { owner, repo, _splat } = Route.useParams();
  const { data } = useSuspenseQuery(newFileTargetQuery({ owner, repo, splat: _splat ?? "" }));
  return (
    <div className="flex max-w-6xl flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="text-lg font-semibold">{m.file_new()}</h2>
      <FileEditor key={`${owner}/${repo}/${_splat}`} owner={owner} repo={repo} {...data} />
    </div>
  );
}
