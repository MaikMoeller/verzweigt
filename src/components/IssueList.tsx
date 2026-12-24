import { Link } from "@tanstack/react-router";
import { CircleDot, GitPullRequest, MessageSquare, Milestone as MilestoneIcon } from "lucide-react";
import type { ReactNode } from "react";
import { canFilterByLabel, ISSUE_SEARCH_DEFAULTS } from "~/lib/issue-search.ts";
import type { IssueSummary } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { Avatar } from "./Avatar.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { IssueStateIcon, LabelBadge } from "./IssueBits.tsx";
import { RelativeTime } from "./RelativeTime.tsx";

function IssueRow({ issue, showRepo, status }: { issue: IssueSummary; showRepo: boolean; status: ReactNode }) {
  const params = { owner: issue.owner, repo: issue.repo, number: String(issue.number) };
  return (
    <li className="flex gap-3 border-b border-border-subtle px-4 py-3 last:border-0 has-[[data-row-link]:focus-visible]:bg-muted">
      <IssueStateIcon item={issue} className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {showRepo ? (
            <Link
              to="/$owner/$repo"
              params={{ owner: issue.owner, repo: issue.repo }}
              className="text-muted-foreground hover:underline"
            >
              {issue.owner}/{issue.repo}
            </Link>
          ) : null}
          <Link
            to={issue.isPull ? "/$owner/$repo/pulls/$number" : "/$owner/$repo/issues/$number"}
            params={params}
            // Ziel von j/k in Listen mit Tastatur (useListKeys); die Zeile zeigt den Fokus als Fläche
            data-row-link
            className="font-medium hover:underline"
          >
            {issue.title}
          </Link>
          {issue.labels.map((label) =>
            !canFilterByLabel(label.name) ? (
              <LabelBadge key={label.id} label={label} />
            ) : (
              <Link
                key={label.id}
                to={issue.isPull ? "/$owner/$repo/pulls" : "/$owner/$repo/issues"}
                params={{ owner: issue.owner, repo: issue.repo }}
                search={{ ...ISSUE_SEARCH_DEFAULTS, label: label.name }}
                className="rounded-full"
              >
                <LabelBadge label={label} className="hover:opacity-80" />
              </Link>
            ),
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            #{issue.number} ·{" "}
            {issue.state === "open"
              ? m.issue_opened_by({ login: issue.author.login })
              : issue.merged
                ? m.pull_merged()
                : m.issue_closed()}{" "}
            <RelativeTime iso={issue.state === "open" ? issue.createdAt : issue.closedAt || issue.updatedAt} />
          </span>
          {issue.milestone ? (
            <span className="flex items-center gap-1">
              <MilestoneIcon aria-hidden="true" className="size-3.5" />
              {issue.milestone.title}
            </span>
          ) : null}
        </p>
        {status}
      </div>
      <div className="flex shrink-0 items-start gap-3 text-muted-foreground">
        {issue.assignees.length > 0 ? (
          <span className="flex -space-x-1.5">
            {issue.assignees.slice(0, 3).map((person) => (
              <Avatar
                key={person.login}
                src={person.avatar}
                name={person.login}
                size={20}
                className="ring-2 ring-surface"
              />
            ))}
          </span>
        ) : null}
        {issue.comments > 0 ? (
          <span className="flex items-center gap-1 text-xs">
            <MessageSquare aria-hidden="true" className="size-3.5" />
            <span className="sr-only">{m.issue_comments()}</span>
            {issue.comments}
          </span>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Issues oder Pull Requests als Liste wie in Forgejo: Zustand, Titel mit Labels, Nummer, Autor, Zeit, Kommentare;
 * `status` setzt eine Zeile darunter (Prüfungen und Reviews eines Pull Requests), `empty` ersetzt die leere Liste.
 */
export function IssueList<T extends IssueSummary>({
  issues,
  showRepo = false,
  pulls = false,
  status,
  empty,
}: {
  issues: T[];
  showRepo?: boolean;
  pulls?: boolean;
  status?: (issue: T) => ReactNode;
  empty?: ReactNode;
}) {
  if (issues.length === 0)
    return (
      empty ??
      (pulls ? (
        <EmptyState icon={<GitPullRequest aria-hidden="true" />} title={m.pulls_empty()} text={m.pulls_empty_text()} />
      ) : (
        <EmptyState icon={<CircleDot aria-hidden="true" />} title={m.issues_empty()} text={m.issues_empty_text()} />
      ))
    );
  return (
    <ul>
      {issues.map((issue) => (
        <IssueRow
          key={`${issue.owner}/${issue.repo}#${issue.number}`}
          issue={issue}
          showRepo={showRepo}
          status={status?.(issue)}
        />
      ))}
    </ul>
  );
}
