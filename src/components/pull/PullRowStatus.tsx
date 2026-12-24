import { Eye } from "lucide-react";
import { hasConflict } from "~/lib/pull-filters.ts";
import type { PullSummary } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { PullStateItems, StatusItem } from "./StatusBits.tsx";

/**
 * Stand eines Pull Requests in der Liste: Prüfungen, Konflikt, Entwurf, Reviews, ob die angemeldete Person ein
 * Review schuldet, und die Größe. Bei geschlossenen nur die Größe.
 */
export function PullRowStatus({ pull }: { pull: PullSummary }) {
  const open = pull.state === "open";
  return (
    <ul aria-label={m.pull_row_status()} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {open ? (
        <PullStateItems checks={pull.checks} conflict={hasConflict(pull)} draft={pull.draft} review={pull.review} />
      ) : null}
      {open && pull.waitingOnViewer ? (
        <StatusItem icon={<Eye aria-hidden="true" />} className="font-medium text-foreground">
          {m.pull_review_requested_you()}
        </StatusItem>
      ) : null}
      <StatusItem className="text-muted-foreground">
        <span aria-hidden="true">
          <span className="text-added-foreground">+{pull.additions}</span>{" "}
          <span className="text-deleted-foreground">−{pull.deletions}</span>
        </span>
        <span className="sr-only">
          {m.pull_lines_changed({ additions: pull.additions, deletions: pull.deletions })}
        </span>
        <span>· {m.pull_files({ files: pull.changedFiles })}</span>
      </StatusItem>
    </ul>
  );
}
