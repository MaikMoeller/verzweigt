import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Eye, MessageSquare } from "lucide-react";
import { useState } from "react";
import type { ReviewRequestFailure } from "~/lib/branch-types.ts";
import { latestReviews } from "~/lib/reviews.ts";
import type { Review, ReviewState } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { reviewerCandidatesQuery } from "~/queries/index.ts";
import { setReviewRequest } from "~/server/fns/review-requests.ts";
import { Avatar } from "../Avatar.tsx";
import { Empty, Option, Picker, Section } from "../issue/SidebarParts.tsx";
import { useIssueAction } from "../issue/use-issue-action.ts";
import { mutationErrorText } from "../mutation-error.ts";

const ICON: Record<ReviewState, { icon: typeof CircleCheck; label: () => string; className: string }> = {
  approved: { icon: CircleCheck, label: m.reviewer_approved, className: "text-added-foreground" },
  changes_requested: { icon: CircleX, label: m.reviewer_changes_requested, className: "text-deleted-foreground" },
  commented: { icon: MessageSquare, label: m.reviewer_commented, className: "text-muted-foreground" },
  request_review: { icon: Eye, label: m.reviewer_requested, className: "text-muted-foreground" },
  pending: { icon: Eye, label: m.reviewer_requested, className: "text-muted-foreground" },
};

const FAILURE_TEXT: Record<ReviewRequestFailure, () => string> = {
  not_valid: m.reviewer_failed_not_valid,
  closed: m.reviewer_failed_closed,
  forbidden: m.reviewer_failed_forbidden,
  not_found: m.reviewer_failed_not_found,
  unknown: m.reviewer_failed_unknown,
};

type Key = { owner: string; repo: string; number: number };

/**
 * Reviews je Person; mit `canRequest` fordert ein Zahnrad Reviews an und nimmt offene Anfragen zurück. Wer das darf,
 * entscheidet Forgejo (CanDoerChangeReviewRequests in services/issue/assignee.go: Autorin, Owner, Mitarbeitende,
 * Teams mit Leserecht); Verzweigt bietet es mit Schreibrecht und der Autorin an und zeigt eine Ablehnung als Meldung.
 */
export function ReviewersSection({
  pullKey,
  author,
  reviews,
  canRequest,
}: {
  pullKey: Key;
  author: string;
  reviews: Review[];
  canRequest: boolean;
}) {
  const latest = latestReviews(reviews);
  const requested = new Set(latest.filter((r) => r.state === "request_review").map((r) => r.author.login));
  const request = useIssueAction(pullKey, (input: { reviewer: string; add: boolean }) =>
    setReviewRequest({ data: { ...pullKey, ...input } }),
  );
  const failure = request.data && !request.data.ok ? FAILURE_TEXT[request.data.reason]() : null;
  const error = request.error ? mutationErrorText(request.error) : failure;
  return (
    <Section
      title={m.pull_sidebar_reviewers()}
      picker={
        canRequest ? (
          <ReviewerPicker
            pullKey={pullKey}
            author={author}
            requested={requested}
            disabled={request.isPending}
            onToggle={(reviewer) => request.mutate({ reviewer, add: !requested.has(reviewer) })}
          />
        ) : null
      }
    >
      {latest.length === 0 ? (
        <Empty>{m.pull_sidebar_no_reviews()}</Empty>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {latest.map((review) => {
            const look = ICON[review.state];
            return (
              <li key={review.author.login} className="flex items-center gap-2">
                <Avatar src={review.author.avatar} name={review.author.login} size={20} />
                <span className="min-w-0 flex-1 truncate">{review.author.login}</span>
                <look.icon role="img" aria-label={look.label()} className={`size-4 shrink-0 ${look.className}`} />
              </li>
            );
          })}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {error}
        </p>
      ) : null}
    </Section>
  );
}

/** Alle, die Forgejo als Reviewer nennt; gedrückt ist, wer gerade angefragt ist. Geladen erst beim Öffnen. */
function ReviewerPicker({
  pullKey,
  author,
  requested,
  disabled,
  onToggle,
}: {
  pullKey: Key;
  author: string;
  requested: Set<string>;
  disabled: boolean;
  onToggle: (reviewer: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data, isError } = useQuery({
    ...reviewerCandidatesQuery({ owner: pullKey.owner, repo: pullKey.repo, author }),
    enabled: open,
  });
  return (
    <Picker label={m.reviewer_request()} onOpenChange={setOpen}>
      {isError ? <Empty>{m.reviewer_failed_unknown()}</Empty> : null}
      {!data && !isError ? <Empty>{m.loading()}</Empty> : null}
      {data?.length === 0 ? <Empty>{m.reviewer_none_available()}</Empty> : null}
      {data?.map((person) => (
        <Option
          key={person.login}
          checked={requested.has(person.login)}
          disabled={disabled}
          onSelect={() => onToggle(person.login)}
        >
          <span className="flex items-center gap-2">
            <Avatar src={person.avatar} name={person.login} size={18} />
            {person.login}
          </span>
        </Option>
      ))}
    </Picker>
  );
}
