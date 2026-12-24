import { matchesPullFilter, type PullFilter } from "~/lib/pull-filters.ts";
import type { PullSummary } from "~/lib/pull-list-types.ts";
import { m } from "~/paraglide/messages.js";
import { segmentClass } from "../ui/segmented.ts";

const LABEL: Record<PullFilter | "", () => string> = {
  "": m.pulls_filter_all,
  ready: m.pulls_filter_ready,
  broken: m.pulls_filter_broken,
  waiting: m.pulls_filter_waiting,
};

/**
 * Schnellfilter über der Liste offener Pull Requests: alle, bereit, kaputt und, angemeldet, wartet auf mich; je mit
 * der Zahl auf dieser Seite. Die API filtert nicht nach diesen Zuständen, deshalb steht dabei, dass sie nur die
 * geladene Seite betrachten.
 */
export function PullQuickFilters({
  pulls,
  active,
  signedIn,
  loading = false,
  select,
}: {
  pulls: PullSummary[];
  active: PullFilter | "";
  signedIn: boolean;
  /** Prüfungen und Reviews laden noch: nur „alle“ hat schon eine Zahl */
  loading?: boolean;
  select: (filter: PullFilter | "") => void;
}) {
  const filters: (PullFilter | "")[] = signedIn ? ["", "ready", "broken", "waiting"] : ["", "ready", "broken"];
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-2">
      <fieldset className="flex min-w-0 flex-wrap items-center gap-1">
        <legend className="sr-only">{m.pulls_filters_label()}</legend>
        {filters.map((filter) => (
          <button
            key={filter || "all"}
            type="button"
            aria-pressed={active === filter}
            onClick={() => select(filter)}
            className={segmentClass(active === filter)}
          >
            {LABEL[filter]()}
            <span className="text-muted-foreground">
              {loading && filter ? "…" : pulls.filter((pull) => matchesPullFilter(pull, filter)).length}
            </span>
          </button>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground sm:ml-auto">{m.pulls_filter_page_note()}</p>
    </div>
  );
}
