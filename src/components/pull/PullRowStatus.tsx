import { Eye } from "lucide-react";
import { cn } from "~/lib/cn.ts";
import { hasConflict } from "~/lib/pull-filters.ts";
import type { PullSummary } from "~/lib/pull-list-types.ts";
import { m } from "~/paraglide/messages.js";
import { Skeleton } from "../ui/skeleton.tsx";
import { PullStateItems, SignalItems, StatusItem } from "./StatusBits.tsx";
import type { SignalState } from "./use-pull-signals.ts";

/** So hoch wie eine Textzeile; die Liste sagt mit aria-busy, dass sie noch lädt */
const Placeholder = ({ className }: { className: string }) => (
  <li aria-hidden="true" className="flex h-4 items-center">
    <Skeleton className={cn("h-3", className)} />
  </li>
);

/**
 * Stand eines Pull Requests in der Liste: Prüfungen, Reviews, ob die angemeldete Person ein Review schuldet, Konflikt,
 * Entwurf und die Größe. Bei geschlossenen nur die Größe. Solange Prüfungen und Reviews laden, stehen Platzhalter da;
 * auf dem Telefon haben beide eine eigene Zeile, damit beim Nachladen nichts springt.
 */
export function PullRowStatus({ pull, signals = "ready" }: { pull: PullSummary; signals?: SignalState }) {
  const open = pull.state === "open";
  return (
    <ul aria-label={m.pull_row_status()} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {open && signals === "loading" ? (
        <>
          <Placeholder className="w-22" />
          <Placeholder className="w-28" />
        </>
      ) : null}
      {open && signals === "ready" ? <SignalItems checks={pull.checks} review={pull.review} /> : null}
      {open && pull.waitingOnViewer ? (
        <StatusItem icon={<Eye aria-hidden="true" />} className="font-medium text-foreground">
          {m.pull_review_requested_you()}
        </StatusItem>
      ) : null}
      {open && signals !== "error" ? <li aria-hidden="true" className="basis-full sm:hidden" /> : null}
      {open ? <PullStateItems conflict={hasConflict(pull)} draft={pull.draft} /> : null}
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
