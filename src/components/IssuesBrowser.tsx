import type { LinkProps } from "@tanstack/react-router";
import { CircleCheck, CircleDot, GitPullRequest, Search, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { IssueSummary, Page } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { IssueList } from "./IssueList.tsx";
import { Pagination } from "./Pagination.tsx";
import { segmentClass } from "./ui/segmented.ts";

export type IssueBrowserSearch = { state: "open" | "closed"; q: string; page: number };

/** Ein gesetzter Filter (Label, Meilenstein) als Chip zum Entfernen */
export type ActiveFilter = { key: string; name: string; label: ReactNode; remove: () => void };

/**
 * Karte mit Umschalter offen/geschlossen, Suche, gesetzten Filtern, Liste und Seiten. Zustand, Suche und Seite stehen
 * in der URL; `go` navigiert mit den geänderten Werten.
 */
export function IssuesBrowser({
  data,
  counts,
  search,
  go,
  linkPage,
  filters = [],
  showRepo = false,
  pulls = false,
  toolbar,
  quickFilters,
  list,
}: {
  data: Page<IssueSummary>;
  counts?: { open: number; closed: number };
  search: IssueBrowserSearch;
  go: (next: Partial<IssueBrowserSearch>) => void;
  linkPage: (page: number) => LinkProps;
  filters?: ActiveFilter[];
  showRepo?: boolean;
  /** Pull Requests statt Issues: Symbole und leere Liste */
  pulls?: boolean;
  toolbar?: ReactNode;
  /** Zeile unter Suche und Umschaltern, etwa die Schnellfilter der Pull Requests */
  quickFilters?: ReactNode;
  /** Ersetzt die Liste aus `data`, etwa durch eine gefilterte mit Zeilen für den Stand */
  list?: ReactNode;
}) {
  const [q, setQ] = useState(search.q);
  useEffect(() => setQ(search.q), [search.q]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    go({ q: q.trim(), page: 1 });
  };
  const stateButton = (state: "open" | "closed", count: number | undefined) => (
    <button
      type="button"
      aria-pressed={search.state === state}
      onClick={() => go({ state, page: 1 })}
      className={segmentClass(search.state === state)}
    >
      {state === "open" ? (
        pulls ? (
          <GitPullRequest aria-hidden="true" className="size-4" />
        ) : (
          <CircleDot aria-hidden="true" className="size-4" />
        )
      ) : (
        <CircleCheck aria-hidden="true" className="size-4" />
      )}
      {state === "open" ? m.issues_open() : m.issues_closed()}
      {count !== undefined ? <span className="text-muted-foreground">{count}</span> : null}
    </button>
  );
  return (
    <div className="flex flex-col">
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
          {stateButton("open", counts?.open)}
          {stateButton("closed", counts?.closed)}
          <search className="ml-auto flex min-w-48 flex-1 basis-full sm:max-w-xs sm:basis-auto">
            <form onSubmit={submit} className="flex min-w-0 flex-1">
              <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border px-2.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
                <Search aria-hidden="true" className="size-3.5" />
                <input
                  type="search"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder={pulls ? m.pulls_search_placeholder() : m.issues_search_placeholder()}
                  aria-label={pulls ? m.pulls_search_placeholder() : m.issues_search_placeholder()}
                  className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
                />
              </label>
            </form>
          </search>
          {toolbar}
        </div>
        {quickFilters}
        {filters.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
            <span className="text-xs text-muted-foreground">{m.issues_filtered_by()}</span>
            {filters.map((filter) => (
              <span key={filter.key} className="flex items-center gap-1">
                {filter.label}
                <button
                  type="button"
                  onClick={filter.remove}
                  aria-label={m.issues_remove_filter({ name: filter.name })}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        {list ?? <IssueList issues={data.items} showRepo={showRepo} pulls={pulls} />}
      </section>
      <Pagination page={data.page} total={data.total} limit={data.limit} link={linkPage} />
    </div>
  );
}
