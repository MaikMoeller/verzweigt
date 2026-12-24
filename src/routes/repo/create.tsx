import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { NewRepoForm } from "~/components/NewRepoForm.tsx";
import { optionalText, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { newRepoOptionsQuery } from "~/queries/new-repo.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

/** `owner` wählt den Besitzer vor */
const searchSchema = searchParams({ owner: optionalText({ max: 100 }) });

/** Adresse wie in Forgejo (routers/web/web.go); `repo` ist dort als Name reserviert. */
export const Route = createFileRoute("/repo/create")({
  validateSearch: searchSchema,
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loader: ({ context }) => context.queryClient.ensureQueryData(newRepoOptionsQuery()),
  head: () => pageTitle(m.repo_new()),
  component: NewRepoPage,
});

function NewRepoPage() {
  const { owner } = Route.useSearch();
  const { data: options } = useSuspenseQuery(newRepoOptionsQuery());
  return (
    <div className="flex max-w-3xl flex-col gap-5 px-6 pt-7 pb-12 md:px-9">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{m.repo_new()}</h1>
        <p className="mt-1 text-muted-foreground">
          {m.repo_new_subtitle()}
          {options.canImport ? (
            <>
              {" "}
              <Link to="/repo/migrate" className="text-foreground underline underline-offset-4">
                {m.repo_new_to_import()}
              </Link>
            </>
          ) : null}
        </p>
      </div>
      <NewRepoForm preferred={owner} />
    </div>
  );
}
