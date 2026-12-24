import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { FileEditor } from "~/components/files/FileEditor.tsx";
import { NotEditableNotice } from "~/components/files/NotEditableNotice.tsx";
import { canEditFiles } from "~/lib/file-edit.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { fileForEditQuery } from "~/queries/file-edit.ts";
import { refsQuery, repoQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

/** Datei bearbeiten: /owner/repo/edit/<branch>/<pfad> (in Forgejo /_edit/…, routers/web/web.go) */
export const Route = createFileRoute("/$owner/$repo/edit/$")({
  // Nur angemeldet; sonst zur Anmeldung und danach wieder hierher
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loader: async ({ context, params }) => {
    const repo = await context.queryClient.ensureQueryData(repoQuery(params));
    if (!canEditFiles(repo)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(fileForEditQuery({ ...params, splat: params._splat ?? "" })),
      context.queryClient.ensureQueryData(refsQuery(params)),
    ]);
  },
  head: ({ params }) => pageTitle(m.file_edit(), `${params.owner}/${params.repo}`),
  component: EditFilePage,
});

function EditFilePage() {
  const { owner, repo, _splat } = Route.useParams();
  const { data } = useSuspenseQuery(fileForEditQuery({ owner, repo, splat: _splat ?? "" }));
  const { branch, path, sha, canPush, content } = data;
  return (
    <div className="flex max-w-6xl flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="text-lg font-semibold">{m.file_edit()}</h2>
      {content.ok ? (
        <FileEditor
          key={`${owner}/${repo}/${_splat}/${sha}`}
          owner={owner}
          repo={repo}
          branch={branch}
          canPush={canPush}
          dir=""
          file={{ path, sha, text: content.text, eol: content.eol }}
        />
      ) : (
        <NotEditableNotice owner={owner} repo={repo} branch={branch} path={path} reason={content.reason} />
      )}
    </div>
  );
}
