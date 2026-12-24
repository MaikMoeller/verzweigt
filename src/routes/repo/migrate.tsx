import { createFileRoute, Link } from "@tanstack/react-router";
import { ImportRepoForm } from "~/components/ImportRepoForm.tsx";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { newRepoOptionsQuery } from "~/queries/new-repo.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

/** Adresse wie in Forgejo (routers/web/web.go) */
export const Route = createFileRoute("/repo/migrate")({
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loader: ({ context }) => context.queryClient.ensureQueryData(newRepoOptionsQuery()),
  head: () => pageTitle(m.repo_import()),
  component: ImportRepoPage,
});

function ImportRepoPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-5 px-6 pt-7 pb-12 md:px-9">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{m.repo_import()}</h1>
        <p className="mt-1 text-muted-foreground">
          {m.repo_import_subtitle()}{" "}
          <Link to="/repo/create" className="text-foreground underline underline-offset-4">
            {m.repo_import_to_new()}
          </Link>
        </p>
      </div>
      <ImportRepoForm />
    </div>
  );
}
