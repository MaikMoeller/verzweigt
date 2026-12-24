import { Link } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { ISSUE_SEARCH_DEFAULTS } from "~/lib/issue-search.ts";
import { milestoneKeys } from "~/lib/milestones.ts";
import type { Milestone } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { deleteMilestone, setMilestoneState } from "~/server/fns/milestones.ts";
import { RelativeTime } from "../RelativeTime.tsx";
import { ConfirmButton } from "../settings/SettingsPanel.tsx";
import { useScopedAction } from "../settings/use-settings-action.ts";
import { Button } from "../ui/button.tsx";

type RepoKey = { owner: string; repo: string };

/** Meilenstein mit Fortschritt; `onEdit` gibt es nur mit Schreibrecht, dann auch Schließen und Löschen */
export function MilestoneRow({
  repoKey,
  milestone,
  onEdit,
}: {
  repoKey: RepoKey;
  milestone: Milestone;
  onEdit?: () => void;
}) {
  return (
    <li className="flex flex-col gap-3 px-4 py-3.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
        <MilestoneText repoKey={repoKey} milestone={milestone} />
        <Progress milestone={milestone} />
      </div>
      {onEdit ? <MilestoneActions repoKey={repoKey} milestone={milestone} onEdit={onEdit} /> : null}
    </li>
  );
}

function MilestoneText({ repoKey, milestone }: { repoKey: RepoKey; milestone: Milestone }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <Link
        to="/$owner/$repo/issues"
        params={repoKey}
        search={{ ...ISSUE_SEARCH_DEFAULTS, milestone: milestone.title }}
        className="truncate font-medium hover:underline"
      >
        {milestone.title}
      </Link>
      {milestone.description ? <p className="line-clamp-2 text-muted-foreground">{milestone.description}</p> : null}
      <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
        {milestone.state === "closed" && milestone.closedAt ? (
          <span>
            {m.milestone_closed()} <RelativeTime iso={milestone.closedAt} />
          </span>
        ) : milestone.dueOn ? (
          <span className="flex items-center gap-1">
            <CalendarClock aria-hidden="true" className="size-3.5" />
            {m.milestone_due()} <RelativeTime iso={milestone.dueOn} />
          </span>
        ) : null}
        <span>{m.milestone_counts({ open: milestone.openIssues, closed: milestone.closedIssues })}</span>
      </p>
    </div>
  );
}

function Progress({ milestone }: { milestone: Milestone }) {
  const total = milestone.openIssues + milestone.closedIssues;
  const percent = total ? Math.round((milestone.closedIssues / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2 sm:w-56">
      <div
        role="progressbar"
        aria-label={m.milestone_progress({ title: milestone.title })}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-added-foreground" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{percent}%</span>
    </div>
  );
}

function MilestoneActions({
  repoKey,
  milestone,
  onEdit,
}: {
  repoKey: RepoKey;
  milestone: Milestone;
  onEdit: () => void;
}) {
  const { id, title } = milestone;
  const keys = milestoneKeys(repoKey);
  const toggle = useScopedAction(keys, (state: Milestone["state"]) =>
    setMilestoneState({ data: { ...repoKey, id, state } }),
  );
  const remove = useScopedAction(keys, () => deleteMilestone({ data: { ...repoKey, id } }));
  const pending = toggle.mutation.isPending || remove.mutation.isPending;
  const error = toggle.error ?? remove.error;
  const open = milestone.state === "open";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" aria-label={m.settings_edit_named({ name: title })} onClick={onEdit}>
        {m.settings_edit()}
      </Button>
      <Button
        variant="outline"
        size="sm"
        aria-label={open ? m.milestone_close_named({ title }) : m.milestone_reopen_named({ title })}
        disabled={pending}
        onClick={() => toggle.mutation.mutate(open ? "closed" : "open")}
      >
        {open ? m.milestone_close() : m.milestone_reopen()}
      </Button>
      <ConfirmButton
        title={m.milestone_delete_title({ title })}
        text={m.milestone_delete_text()}
        confirmLabel={m.settings_delete()}
        aria-label={m.settings_delete_named({ name: title })}
        disabled={pending}
        onConfirm={() => remove.mutation.mutate(undefined)}
      >
        {m.settings_delete()}
      </ConfirmButton>
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {error}
        </p>
      ) : null}
    </div>
  );
}
