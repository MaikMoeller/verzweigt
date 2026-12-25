import { CircleAlert, CircleCheck, CircleDot, CircleX, GitPullRequestDraft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/cn.ts";
import type { ReviewStatus } from "~/lib/pull-list-types.ts";
import type { CheckState } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { CHECK_ICON, CHECK_SHORT } from "./CheckBits.tsx";

const REVIEW: Record<ReviewStatus, { icon: ReactNode; className: string; text: () => string }> = {
  approved: {
    icon: <CircleCheck aria-hidden="true" />,
    className: "text-added-foreground",
    text: m.pull_review_approved,
  },
  changes_requested: {
    icon: <CircleX aria-hidden="true" />,
    className: "text-deleted-foreground",
    text: m.pull_review_changes,
  },
  none: { icon: <CircleDot aria-hidden="true" />, className: "text-muted-foreground", text: m.pull_review_none },
};

/** Ein Merkmal: Symbol mit sichtbarem Text, damit es ohne Farbe und für Screenreader lesbar bleibt */
export function StatusItem({
  icon,
  className,
  children,
}: {
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li className={cn("flex items-center gap-1 [&_svg]:size-3.5", className)}>
      {icon}
      {children}
    </li>
  );
}

/** Prüfungen und Reviews eines offenen Pull Requests, in der Liste (nachgeladen) und in seinem Kopf */
export function SignalItems({ checks, review }: { checks: CheckState | ""; review: ReviewStatus }) {
  const verdict = REVIEW[review];
  return (
    <>
      {checks ? (
        <StatusItem icon={CHECK_ICON[checks].icon} className={CHECK_ICON[checks].className}>
          {CHECK_SHORT[checks]()}
        </StatusItem>
      ) : null}
      <StatusItem icon={verdict.icon} className={verdict.className}>
        {verdict.text()}
      </StatusItem>
    </>
  );
}

/** Konflikt und Entwurf; beides kommt schon mit dem Pull Request selbst */
export function PullStateItems({ conflict, draft }: { conflict: boolean; draft: boolean }) {
  return (
    <>
      {conflict ? (
        <StatusItem icon={<CircleAlert aria-hidden="true" />} className="text-warning-foreground">
          {m.pull_conflict()}
        </StatusItem>
      ) : null}
      {draft ? (
        <StatusItem icon={<GitPullRequestDraft aria-hidden="true" />} className="text-muted-foreground">
          {m.pull_state_draft()}
        </StatusItem>
      ) : null}
    </>
  );
}
