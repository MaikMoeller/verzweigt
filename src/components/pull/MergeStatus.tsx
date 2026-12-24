import { Link } from "@tanstack/react-router";
import { ArrowDown, CircleAlert } from "lucide-react";
import { hasConflict, reviewStatus } from "~/lib/pull-filters.ts";
import type { PullPage } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { PullStateItems, StatusItem } from "./StatusBits.tsx";

/** Anker des Merge-Panels unter der Unterhaltung */
export const MERGE_ANCHOR = "merge";

/** Springt zum Panel, wenn es schon auf der Seite steht; sonst holt sich das Panel den Fokus nach dem Wechsel selbst */
const focusPanel = () => document.getElementById(MERGE_ANCHOR)?.focus();

/**
 * Stand eines offenen Pull Requests in seinem Kopf, auf jedem Tab: dieselben Merkmale wie in der Liste, dazu ein Link
 * zum Merge-Panel. Wie viele Zustimmungen der Branch-Schutz verlangt, weiß die Seite nicht; „bereit“ sagt sie nicht.
 */
export function MergeStatus({ owner, repo, page }: { owner: string; repo: string; page: PullPage }) {
  const { issue: pull, checks, reviews, dependencies } = page;
  if (pull.state !== "open" || pull.merged) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
      <ul aria-label={m.pull_row_status()} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <PullStateItems
          checks={checks.state}
          conflict={hasConflict(pull)}
          // „Entwurf“ steht schon im Zustand darüber
          draft={false}
          review={reviewStatus(reviews)}
        />
        {dependencies?.blockedBy.some((issue) => issue.state === "open") ? (
          <StatusItem icon={<CircleAlert aria-hidden="true" />} className="text-warning-foreground">
            {m.pull_blocked()}
          </StatusItem>
        ) : null}
      </ul>
      <Link
        to="/$owner/$repo/pulls/$number"
        params={{ owner, repo, number: String(pull.number) }}
        hash={MERGE_ANCHOR}
        // Ein Sprung, kein Tab: ohne Anker in der Adresse nicht als aktuelle Seite markiert
        activeOptions={{ exact: true, includeHash: true }}
        onClick={focusPanel}
        className="flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
      >
        {m.pull_go_to_merge()}
        <ArrowDown aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}
