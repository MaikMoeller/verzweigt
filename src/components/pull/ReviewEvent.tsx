import { CircleCheck, CircleX, Eye, MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/cn.ts";
import { commentAnchor } from "~/lib/comments.ts";
import type { PullPage, ReviewState, TimelineItem } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { Avatar } from "../Avatar.tsx";
import { Markdown } from "../Markdown.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { ReviewThread } from "./ReviewThread.tsx";

const LOOK: Record<ReviewState, { icon: ReactNode; text: () => string; className: string }> = {
  approved: {
    icon: <CircleCheck aria-hidden="true" />,
    text: m.review_approved,
    className: "bg-added text-added-foreground",
  },
  changes_requested: {
    icon: <CircleX aria-hidden="true" />,
    text: m.review_changes_requested,
    className: "bg-deleted text-deleted-foreground",
  },
  commented: { icon: <MessageSquare aria-hidden="true" />, text: m.review_commented, className: "bg-muted" },
  request_review: { icon: <Eye aria-hidden="true" />, text: m.review_requested, className: "bg-muted" },
  pending: { icon: <MessageSquare aria-hidden="true" />, text: m.review_commented, className: "bg-muted" },
};

/** Ein Review in der Unterhaltung: Zustand, Text und seine Fäden mit Ausschnitt des Diffs */
export function ReviewEvent({
  owner,
  repo,
  page,
  item,
  mayEdit,
}: {
  owner: string;
  repo: string;
  page: PullPage;
  item: TimelineItem;
  mayEdit: (login: string) => boolean;
}) {
  const review = page.reviews.find((candidate) => candidate.id === item.reviewId);
  const threads = page.threads.filter((thread) => thread.reviewId === item.reviewId);
  const state = review?.state ?? "commented";
  const look = LOOK[state];
  return (
    <div
      id={commentAnchor(item.id)}
      className="flex scroll-mt-16 flex-col gap-3 rounded-xl target:ring-2 target:ring-ring md:scroll-mt-4"
    >
      <div className="flex items-center gap-3 py-1.5 pl-1 text-muted-foreground sm:pl-11">
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
            look.className,
          )}
        >
          {look.icon}
        </span>
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          <Avatar src={item.actor.avatar} name={item.actor.login} size={18} />
          <span className="font-medium text-foreground">{item.actor.login}</span>
          {look.text()}
          <a
            href={`#${commentAnchor(item.id)}`}
            title={m.comment_link()}
            className="hover:text-foreground hover:underline"
          >
            <RelativeTime iso={item.createdAt} />
          </a>
          {review?.stale ? <span className="text-xs">({m.review_stale()})</span> : null}
          {review?.dismissed ? <span className="text-xs">({m.review_dismissed()})</span> : null}
        </p>
      </div>
      {item.bodyHtml ? (
        <div className="rounded-xl border border-border bg-surface px-4 py-3 sm:ml-11">
          <Markdown html={item.bodyHtml} />
        </div>
      ) : null}
      {threads.length > 0 ? (
        <div className="flex flex-col gap-3 sm:ml-11">
          {threads.map((thread) => (
            <ReviewThread
              key={thread.id}
              owner={owner}
              repo={repo}
              number={page.issue.number}
              thread={thread}
              context
              mayEdit={mayEdit}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
