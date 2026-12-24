import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { CommentArea } from "~/components/issue/CommentArea.tsx";
import { IssueHeader } from "~/components/issue/IssueHeader.tsx";
import { IssueSidebar } from "~/components/issue/IssueSidebar.tsx";
import { IssueTimeline } from "~/components/issue/IssueTimeline.tsx";
import { issuePermissions, uploadTarget } from "~/components/issue/permissions.ts";
import { useCommentDraft } from "~/components/issue/use-comment-draft.ts";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { pageTitle } from "~/lib/title.ts";
import { issueQuery, viewerQuery } from "~/queries/index.ts";

export const Route = createFileRoute("/$owner/$repo/issues/$number")({
  loader: async ({ context, params }) => {
    const number = toIssueNumber(params.number);
    if (number === null) throw notFound();
    const page = await context.queryClient.ensureQueryData(issueQuery({ ...params, number }));
    // Forgejo liefert Pull Requests auch unter /issues/{index}; Verzweigt zeigt sie mit Diff und Reviews
    if (page.issue.isPull) throw redirect({ to: "/$owner/$repo/pulls/$number", params });
    return { title: `${page.issue.title} #${number}` };
  },
  head: ({ params, loaderData }) => pageTitle(loaderData?.title, `${params.owner}/${params.repo}`),
  component: IssueRoute,
});

function IssueRoute() {
  const { owner, repo, number } = Route.useParams();
  // Ein Verweis führt ohne Neuladen zum nächsten Issue; Entwürfe und Meldungen des alten gehen nicht mit
  return <IssueView key={`${owner}/${repo}#${number}`} />;
}

function IssueView() {
  const { owner, repo, number } = Route.useParams();
  const draft = useCommentDraft();
  const { data: page } = useSuspenseQuery(issueQuery({ owner, repo, number: toIssueNumber(number) ?? 0 }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { issue } = page;
  const { canEditIssue } = issuePermissions(page, viewer);
  return (
    <div className="flex flex-col gap-6 px-6 pt-6 pb-12 md:px-9">
      <IssueHeader owner={owner} repo={repo} issue={issue} canEdit={canEditIssue} />
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <IssueTimeline
            owner={owner}
            repo={repo}
            page={page}
            viewer={viewer}
            canEditIssue={canEditIssue}
            onQuote={page.canComment ? draft.quote : undefined}
          />
          <CommentArea
            owner={owner}
            repo={repo}
            issue={issue}
            viewer={viewer}
            dependencies={page.dependencies}
            archived={page.archived}
            canComment={page.canComment}
            canClose={canEditIssue}
            returnTo={`/${owner}/${repo}/issues/${issue.number}`}
            uploads={uploadTarget(page, viewer)}
            draft={draft}
          />
        </div>
        <IssueSidebar owner={owner} repo={repo} page={page} />
      </div>
    </div>
  );
}
