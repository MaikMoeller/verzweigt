import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { CommitFields } from "~/components/files/CommitFields.tsx";
import { useFileCommit } from "~/components/files/use-file-commit.ts";
import { buttonVariants } from "~/components/ui/button.tsx";
import { canEditFiles, defaultMessage } from "~/lib/file-edit.ts";
import { joinSplat } from "~/lib/paths.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { fileForEditQuery } from "~/queries/file-edit.ts";
import { refsQuery, repoQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";
import { deleteFile } from "~/server/fns/file-edit.ts";

/** Datei löschen: /owner/repo/delete/<branch>/<pfad> (in Forgejo /_delete/…, routers/web/web.go) */
export const Route = createFileRoute("/$owner/$repo/delete/$")({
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
  head: ({ params }) => pageTitle(m.file_delete(), `${params.owner}/${params.repo}`),
  component: DeleteFilePage,
});

function DeleteFilePage() {
  const { owner, repo, _splat } = Route.useParams();
  const { data } = useSuspenseQuery(fileForEditQuery({ owner, repo, splat: _splat ?? "" }));
  const { branch, path, sha, canPush } = data;
  const { commit, pending, error } = useFileCommit(
    { owner, repo, branch },
    (target) => deleteFile({ data: { owner, repo, branch, path, sha, ...target } }),
    { deleted: true },
  );
  return (
    <div className="flex max-w-6xl flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <h2 className="text-lg font-semibold">{m.file_delete()}</h2>
      <p>
        <code className="font-mono text-[13px] break-all">{path}</code>
      </p>
      <CommitFields
        owner={owner}
        repo={repo}
        branch={branch}
        canPush={canPush}
        placeholder={defaultMessage("Delete", path)}
        submitLabel={m.file_delete()}
        destructive
        disabled={pending}
        error={error}
        cancel={
          <Link
            to="/$owner/$repo/blob/$"
            params={{ owner, repo, _splat: joinSplat(branch, path) }}
            className={buttonVariants({ variant: "outline" })}
          >
            {m.action_cancel()}
          </Link>
        }
        onCommit={commit}
      />
    </div>
  );
}
