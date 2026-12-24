import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CommentArea } from "~/components/issue/CommentArea.tsx";
import { IssueSidebar } from "~/components/issue/IssueSidebar.tsx";
import { IssueTimeline } from "~/components/issue/IssueTimeline.tsx";
import { canRequestReviews, commentEditor, issuePermissions, uploadTarget } from "~/components/issue/permissions.ts";
import { useCommentDraft } from "~/components/issue/use-comment-draft.ts";
import { MergePanel } from "~/components/pull/MergePanel.tsx";
import { ReviewEvent } from "~/components/pull/ReviewEvent.tsx";
import { ReviewersSection } from "~/components/pull/ReviewersSection.tsx";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { pullQuery, viewerQuery } from "~/queries/index.ts";

export const Route = createFileRoute("/$owner/$repo/pulls/$number/")({
  component: PullConversation,
});

/** Unterhaltung: Text, Kommentare, Reviews mit Fäden und Ereignisse; darunter Prüfungen, Merge und Kommentieren */
function PullConversation() {
  const { owner, repo, number } = Route.useParams();
  const { data: page } = useSuspenseQuery(pullQuery({ owner, repo, number: toIssueNumber(number) ?? 0 }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { issue } = page;
  const { canEditIssue } = issuePermissions(page, viewer);
  const draft = useCommentDraft();
  const mayEdit = commentEditor(page, viewer);
  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <IssueTimeline
          owner={owner}
          repo={repo}
          page={page}
          viewer={viewer}
          canEditIssue={canEditIssue}
          onQuote={page.canComment ? draft.quote : undefined}
          renderReview={(item) => <ReviewEvent owner={owner} repo={repo} page={page} item={item} mayEdit={mayEdit} />}
        />
        <MergePanel owner={owner} repo={repo} page={page} />
        <CommentArea
          owner={owner}
          repo={repo}
          issue={issue}
          viewer={viewer}
          dependencies={page.dependencies}
          archived={page.archived}
          canComment={page.canComment}
          canClose={canEditIssue}
          returnTo={`/${owner}/${repo}/pulls/${issue.number}`}
          uploads={uploadTarget(page, viewer)}
          draft={draft}
        />
      </div>
      <IssueSidebar
        owner={owner}
        repo={repo}
        page={page}
        top={
          <ReviewersSection
            pullKey={{ owner, repo, number: issue.number }}
            author={issue.author.login}
            reviews={page.reviews}
            canRequest={canRequestReviews(page, viewer)}
          />
        }
      />
    </div>
  );
}
