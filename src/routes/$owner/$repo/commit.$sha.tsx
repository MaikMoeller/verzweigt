import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { FolderTree } from "lucide-react";
import { Avatar } from "~/components/Avatar.tsx";
import { CopyButton } from "~/components/CloneButton.tsx";
import { DiffSummary, DiffTruncated, DiffViewSwitch } from "~/components/DiffNotices.tsx";
import { DiffViewer } from "~/components/DiffViewer.tsx";
import { RelativeTime } from "~/components/RelativeTime.tsx";
import { buttonVariants } from "~/components/ui/button.tsx";
import { commitBody, commitTitle, shortSha } from "~/lib/format.ts";
import { oneOf, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { commitQuery } from "~/queries/index.ts";

const searchSchema = searchParams({ view: oneOf(["split", "unified"], "unified") });

export const Route = createFileRoute("/$owner/$repo/commit/$sha")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ view: "unified" as const })] },
  loader: async ({ context, params }) => {
    const commit = await context.queryClient.ensureQueryData(commitQuery(params));
    return { title: commitTitle(commit.message) };
  },
  head: ({ loaderData, params }) =>
    pageTitle(loaderData?.title, loaderData ? `${params.owner}/${params.repo}` : undefined),
  component: CommitPage,
});

function CommitPage() {
  const params = Route.useParams();
  const { view } = Route.useSearch();
  const { data: commit } = useSuspenseQuery(commitQuery(params));
  const body = commitBody(commit.message);
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <section className="rounded-xl border border-border bg-surface" aria-labelledby="commit-title">
        <div className="flex flex-col gap-2 px-5 py-4">
          <h2 id="commit-title" className="min-w-0 text-lg font-semibold">
            {commitTitle(commit.message)}
          </h2>
          {body ? <pre className="whitespace-pre-wrap font-sans text-subtle-foreground">{body}</pre> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-muted/40 px-5 py-3 text-[13px]">
          <span className="flex items-center gap-2">
            <Avatar src={commit.authorAvatar} name={commit.authorName} size={20} />
            <span className="font-medium">{commit.authorLogin || commit.authorName}</span>
            <span className="text-muted-foreground">
              <RelativeTime iso={commit.date} />
            </span>
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-3 text-muted-foreground">
            {commit.parents.length > 0 ? (
              <span>
                {m.commit_parents({ count: commit.parents.length })}{" "}
                {commit.parents.map((parent) => (
                  <Link
                    key={parent}
                    to="/$owner/$repo/commit/$sha"
                    params={{ ...params, sha: parent }}
                    search={{ view }}
                    className="ml-1 font-mono text-foreground hover:underline"
                  >
                    {shortSha(parent)}
                  </Link>
                ))}
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              {m.commit_label()} <span className="font-mono text-foreground">{shortSha(commit.sha)}</span>
              <CopyButton text={() => commit.sha} label={m.commit_copy_sha()} />
            </span>
            <Link
              to="/$owner/$repo/tree/$"
              params={{ owner: params.owner, repo: params.repo, _splat: commit.sha }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <FolderTree aria-hidden="true" />
              {m.commit_browse_files()}
            </Link>
          </span>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <DiffSummary stats={commit.stats} />
        <DiffViewSwitch view={view} />
      </div>
      <DiffTruncated truncated={commit.truncated} omitted={commit.omitted} />
      {/* Zugeklappte Dateien und die Suche im Baum gelten nur für diesen Commit */}
      <DiffViewer key={commit.sha} origin={{ ...params, sha: commit.sha }} files={commit.files} mode={view} />
    </div>
  );
}
