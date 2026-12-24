import { Fragment, type ReactNode } from "react";
import { commentAnchor } from "~/lib/comments.ts";
import type { IssuePage, TimelineItem, Viewer } from "~/lib/types.ts";
import { deleteComment, editComment, editIssue } from "~/server/fns/issue-actions.ts";
import { CommentCard } from "./CommentCard.tsx";
import { commentEditor, uploadTarget } from "./permissions.ts";
import { TimelineEvent } from "./TimelineEvent.tsx";
import { useIssueAction } from "./use-issue-action.ts";
import { useReactions } from "./use-reactions.tsx";

/** Text des Issues, dann Kommentare und Ereignisse in der Reihenfolge von Forgejo; unter Text und Kommentaren die Reaktionen */
export function IssueTimeline({
  owner,
  repo,
  page,
  viewer,
  canEditIssue,
  renderReview,
  onQuote,
}: {
  owner: string;
  repo: string;
  page: IssuePage;
  viewer: Viewer | null;
  /** Titel und Text des Issues: im gesperrten Issue nur mit Schreibrecht (req_edit_issue.go) */
  canEditIssue: boolean;
  /** Reviews eines Pull Requests mit Zustand und Fäden; ohne fehlen sie */
  renderReview?: (item: TimelineItem) => ReactNode;
  /** Zitiert einen Text in den neuen Kommentar; ohne kein Knopf */
  onQuote?: (body: string) => void;
}) {
  const { issue, timeline } = page;
  const key = { owner, repo, number: issue.number };
  const saveBody = useIssueAction(key, (body: string) => editIssue({ data: { ...key, body } }));
  const saveComment = useIssueAction(key, ({ id, body }: { id: number; body: string }) =>
    editComment({ data: { owner, repo, id, body } }),
  );
  const removeComment = useIssueAction(key, (id: number) => deleteComment({ data: { owner, repo, id } }));
  const mayEdit = commentEditor(page, viewer);
  const uploads = uploadTarget(page, viewer);
  const reactions = useReactions(owner, repo, page, viewer);
  return (
    <div className="flex flex-col gap-3">
      <CommentCard
        owner={owner}
        repo={repo}
        author={issue.author}
        createdAt={issue.createdAt}
        edited={false}
        body={issue.body}
        bodyHtml={issue.bodyHtml}
        canEdit={canEditIssue}
        onSave={(body) => saveBody.mutateAsync(body)}
        footer={reactions()}
        onQuote={onQuote}
        uploads={uploads}
      />
      {timeline.map((item) =>
        item.kind === "review" ? (
          <Fragment key={item.id}>{renderReview?.(item)}</Fragment>
        ) : item.kind === "comment" ? (
          <CommentCard
            key={item.id}
            owner={owner}
            repo={repo}
            author={item.actor}
            createdAt={item.createdAt}
            edited={item.updatedAt !== item.createdAt}
            body={item.body}
            bodyHtml={item.bodyHtml}
            canEdit={mayEdit(item.actor.login)}
            onSave={(body) => saveComment.mutateAsync({ id: item.id, body })}
            onDelete={mayEdit(item.actor.login) ? () => removeComment.mutateAsync(item.id) : undefined}
            footer={reactions(item.id)}
            anchor={commentAnchor(item.id)}
            onQuote={onQuote}
            uploads={uploads}
          />
        ) : (
          <TimelineEvent key={item.id} item={item} owner={owner} repo={repo} isPull={issue.isPull} />
        ),
      )}
    </div>
  );
}
