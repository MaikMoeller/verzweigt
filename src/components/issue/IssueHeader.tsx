import { Lock, Pin } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { mutationErrorText } from "~/components/mutation-error.ts";
import type { Issue } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { editIssue } from "~/server/fns/issue-actions.ts";
import { IssueStateBadge } from "../IssueBits.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { useIssueAction } from "./use-issue-action.ts";

/** Titel mit Nummer, Zustand und wer wann eröffnet hat; der Titel lässt sich bearbeiten. Auch für Pull Requests */
export function IssueHeader({
  owner,
  repo,
  issue,
  canEdit,
  summary,
  actions,
}: {
  owner: string;
  repo: string;
  issue: Issue;
  canEdit: boolean;
  /** Statt „eröffnet von … · Kommentare“, etwa die Branches eines Pull Requests */
  summary?: ReactNode;
  /** Knöpfe rechts neben dem Titel, etwa „Zustimmen“ an einem Pull Request */
  actions?: ReactNode;
}) {
  const key = { owner, repo, number: issue.number };
  const [draft, setDraft] = useState<string | null>(null);
  const rename = useIssueAction(key, (title: string) => editIssue({ data: { ...key, title } }));
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!draft?.trim() || rename.isPending) return;
    rename.mutate(draft, { onSuccess: () => setDraft(null) });
  };
  return (
    <header className="flex flex-col gap-3 border-b border-border pb-5">
      {draft === null ? (
        <div className="flex flex-wrap items-start gap-3">
          <h2 className="min-w-0 flex-1 text-xl font-semibold break-words">
            {issue.title} <span className="font-normal text-muted-foreground">#{issue.number}</span>
          </h2>
          {actions}
          {canEdit ? (
            <Button variant="outline" size="sm" onClick={() => setDraft(issue.title)}>
              {m.action_edit()}
            </Button>
          ) : null}
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={m.issue_title_label()}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setDraft(null);
              }}
              maxLength={255}
              required
              autoFocus
              className="min-w-0 flex-1 text-base"
            />
            <Button type="submit" size="sm" disabled={!draft.trim() || rename.isPending}>
              {m.action_save()}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
              {m.action_cancel()}
            </Button>
          </div>
          {rename.isError ? (
            <p role="alert" className="text-deleted-foreground">
              {mutationErrorText(rename.error)}
            </p>
          ) : null}
        </form>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
        <IssueStateBadge item={issue} />
        {issue.pinned ? (
          <Badge>
            <Pin aria-hidden="true" className="size-3" />
            {m.issue_pinned()}
          </Badge>
        ) : null}
        {issue.locked ? (
          <Badge variant="warning">
            <Lock aria-hidden="true" className="size-3" />
            {m.issue_locked_short()}
          </Badge>
        ) : null}
        {summary ?? (
          <>
            <span>
              <span className="font-medium text-foreground">{issue.author.login}</span> {m.issue_opened()}{" "}
              <RelativeTime iso={issue.createdAt} />
            </span>
            <span aria-hidden="true">·</span>
            <span>{m.issue_comment_count({ count: issue.comments })}</span>
          </>
        )}
      </div>
    </header>
  );
}
