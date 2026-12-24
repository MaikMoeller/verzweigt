import { Link } from "@tanstack/react-router";
import {
  CalendarClock,
  CircleCheck,
  CircleDot,
  Clock,
  GitCommitHorizontal,
  GitMerge,
  Link2,
  Lock,
  LockOpen,
  Milestone,
  Pencil,
  Pin,
  PinOff,
  Tag,
  UserRound,
  Workflow,
} from "lucide-react";
import type { ReactNode } from "react";
import type { TimelineItem } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { Avatar } from "../Avatar.tsx";
import { LabelBadge } from "../IssueBits.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { lockReasonText } from "./lock-reasons.ts";

/** Ereignis in der Timeline (alles außer Kommentaren): Symbol, Person, Satz, Zeit */
export function TimelineEvent({
  item,
  owner,
  repo,
  isPull,
}: {
  item: TimelineItem;
  owner: string;
  repo: string;
  isPull: boolean;
}) {
  const { icon, text } = describeEvent(item, owner, repo, isPull);
  return (
    <div className="flex items-center gap-3 py-1.5 pl-1 text-muted-foreground sm:pl-11">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted [&_svg]:size-3.5">
        {icon}
      </span>
      <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
        <Avatar src={item.actor.avatar} name={item.actor.login} size={18} />
        <span className="font-medium text-foreground">{item.actor.login}</span>
        {text}
        <RelativeTime iso={item.createdAt} />
      </p>
    </div>
  );
}

function describeEvent(
  item: TimelineItem,
  owner: string,
  repo: string,
  isPull: boolean,
): { icon: ReactNode; text: ReactNode } {
  switch (item.kind) {
    case "close":
      return {
        icon: <CircleCheck aria-hidden="true" />,
        text: isPull ? m.timeline_pull_closed() : m.timeline_closed(),
      };
    case "reopen":
      return {
        icon: <CircleDot aria-hidden="true" />,
        text: isPull ? m.timeline_pull_reopened() : m.timeline_reopened(),
      };
    case "label":
      return {
        icon: <Tag aria-hidden="true" />,
        text: (
          <>
            {item.added ? m.timeline_label_added() : m.timeline_label_removed()}
            {item.label ? <LabelBadge label={item.label} /> : null}
          </>
        ),
      };
    case "milestone":
      return { icon: <Milestone aria-hidden="true" />, text: milestoneText(item) };
    case "assignee":
      return {
        icon: <UserRound aria-hidden="true" />,
        text: item.added
          ? m.timeline_assigned({ login: item.assignee?.login ?? "" })
          : m.timeline_unassigned({ login: item.assignee?.login ?? "" }),
      };
    case "title":
      return {
        icon: <Pencil aria-hidden="true" />,
        text: m.timeline_title({ old: item.oldTitle, new: item.newTitle }),
      };
    case "due_date":
      // Ohne den Tag: Forgejo nennt ihn hier in der Zeitzone des Servers, dort ist es oft schon der nächste
      return {
        icon: <CalendarClock aria-hidden="true" />,
        text: item.added ? m.timeline_due_date_set() : m.timeline_due_date_removed(),
      };
    case "lock":
      return {
        icon: item.added ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />,
        text: item.added ? lockText(item) : m.timeline_unlocked(),
      };
    case "pin":
      return {
        icon: item.added ? <Pin aria-hidden="true" /> : <PinOff aria-hidden="true" />,
        text: item.added ? m.timeline_pinned() : m.timeline_unpinned(),
      };
    case "dependency":
      return {
        icon: <Workflow aria-hidden="true" />,
        text: (
          <>
            {item.added ? m.timeline_dependency_added() : m.timeline_dependency_removed()}
            <RefLink item={item} />
          </>
        ),
      };
    case "commit_ref":
      return {
        icon: <GitCommitHorizontal aria-hidden="true" />,
        text: (
          <>
            {isPull ? m.timeline_pull_commit_ref() : m.timeline_commit_ref()}
            <Link
              to="/$owner/$repo/commit/$sha"
              params={{ owner, repo, sha: item.commitSha }}
              className="font-mono text-xs text-foreground hover:underline"
            >
              {item.commitSha.slice(0, 10)}
            </Link>
          </>
        ),
      };
    case "push":
      return {
        icon: <GitCommitHorizontal aria-hidden="true" />,
        text: (
          <>
            {item.forcePush ? m.timeline_force_pushed() : m.timeline_pushed({ count: item.commits.length })}
            {item.commits.slice(0, 3).map((sha) => (
              <Link
                key={sha}
                to="/$owner/$repo/commit/$sha"
                params={{ owner, repo, sha }}
                className="font-mono text-xs text-foreground hover:underline"
              >
                {sha.slice(0, 10)}
              </Link>
            ))}
          </>
        ),
      };
    case "merge":
      return { icon: <GitMerge aria-hidden="true" />, text: m.timeline_merged() };
    case "auto_merge":
      return {
        icon: <Clock aria-hidden="true" />,
        text: item.added ? m.timeline_auto_merge_scheduled() : m.timeline_auto_merge_cancelled(),
      };
    default:
      return { icon: <Link2 aria-hidden="true" />, text: refText(item, isPull) };
  }
}

const lockText = (item: TimelineItem) =>
  item.body.trim() ? m.timeline_locked_reason({ reason: lockReasonText(item.body) }) : m.timeline_locked();

function milestoneText(item: TimelineItem): string {
  if (!item.milestone) return m.timeline_milestone_removed({ milestone: item.oldMilestone });
  if (!item.oldMilestone) return m.timeline_milestone_added({ milestone: item.milestone });
  return m.timeline_milestone_changed({ old: item.oldMilestone, new: item.milestone });
}

function refText(item: TimelineItem, isPull: boolean): ReactNode {
  if (!item.ref) return isPull ? m.timeline_pull_referenced() : m.timeline_referenced();
  return (
    <>
      {isPull ? m.timeline_pull_referenced_from() : m.timeline_referenced_from()}
      <RefLink item={item} />
    </>
  );
}

/** Titel und Verweis des anderen Issues oder Pull Requests */
function RefLink({ item: { ref } }: { item: TimelineItem }) {
  if (!ref) return null;
  return (
    <Link
      to={ref.isPull ? "/$owner/$repo/pulls/$number" : "/$owner/$repo/issues/$number"}
      params={{ owner: ref.owner, repo: ref.repo, number: String(ref.number) }}
      className="min-w-0 truncate text-foreground hover:underline"
    >
      {ref.title} <span className="text-muted-foreground">{`${ref.owner}/${ref.repo}#${ref.number}`}</span>
    </Link>
  );
}
