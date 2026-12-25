import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router";
import { Inbox, ListFilter } from "lucide-react";
import { useRef, useState } from "react";
import { EmptyState } from "~/components/EmptyState.tsx";
import { IssueList } from "~/components/IssueList.tsx";
import { KeyboardHelp, listKeys } from "~/components/KeyboardHelp.tsx";
import { Pagination } from "~/components/Pagination.tsx";
import { PullQuickFilters } from "~/components/pull/PullQuickFilters.tsx";
import { PullRowStatus } from "~/components/pull/PullRowStatus.tsx";
import { segmentClass } from "~/components/ui/segmented.ts";
import { useListKeys } from "~/components/use-list-keys.ts";
import { forgejoUrl } from "~/lib/forgejo-links.ts";
import { INBOX_GROUPS, ownerChoices } from "~/lib/inbox.ts";
import { matchesPullFilter, PULL_FILTERS } from "~/lib/pull-filters.ts";
import { oneOf, pageNumber, searchParams, text } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { appInfoQuery, inboxQuery, viewerQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";

const searchSchema = searchParams({
  group: oneOf(INBOX_GROUPS, "review"),
  owner: text(100),
  filter: oneOf(["", ...PULL_FILTERS], ""),
  page: pageNumber,
});

const DEFAULTS = { group: "review" as const, owner: "", filter: "" as const, page: 1 };

const GROUP_LABELS = {
  review: () => m.inbox_review(),
  created: () => m.inbox_created(),
  all: () => m.inbox_all(),
};

/**
 * Inbox: offene Pull Requests aller Repos, deren Review die angemeldete Person schuldet, die sie eröffnet hat oder
 * alle, optional eines Besitzers; Gruppe, Besitzer und Schnellfilter stehen in der URL. Mit `j`/`k`/`Enter`/`o`
 * bedienbar; Merge und Review bleiben in der Einzelansicht.
 */
export const Route = createFileRoute("/pulls")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams(DEFAULTS)] },
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loaderDeps: ({ search }) => ({ group: search.group, owner: search.owner, page: search.page }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(inboxQuery(deps)),
  head: () => pageTitle(m.nav_pulls()),
  component: InboxPage,
});

type InboxSearch = ReturnType<typeof searchSchema>;

/** Gruppe und Besitzer als Links, damit jede Ansicht verlinkbar ist */
function InboxNav({ search, owners }: { search: InboxSearch; owners: string[] }) {
  return (
    <>
      <nav aria-label={m.inbox_groups()} className="flex flex-wrap gap-1">
        {INBOX_GROUPS.map((group) => (
          <Link
            key={group}
            to="/pulls"
            search={{ ...search, group, page: 1 }}
            aria-current={search.group === group ? "page" : undefined}
            className={segmentClass(search.group === group)}
          >
            {GROUP_LABELS[group]()}
          </Link>
        ))}
      </nav>
      <nav aria-label={m.inbox_owner()} className="-mt-3 flex flex-wrap items-center gap-1 text-[13px]">
        <span className="pr-1 text-muted-foreground">{m.inbox_owner()}</span>
        {["", ...owners].map((owner) => (
          <Link
            key={owner || "all"}
            to="/pulls"
            search={{ ...search, owner, page: 1 }}
            aria-current={search.owner === owner ? "page" : undefined}
            className={segmentClass(search.owner === owner)}
          >
            {owner || m.inbox_owner_all()}
          </Link>
        ))}
      </nav>
    </>
  );
}

function InboxPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data } = useSuspenseQuery(inboxQuery({ group: search.group, owner: search.owner, page: search.page }));
  const { data: app } = useSuspenseQuery(appInfoQuery());
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const [help, setHelp] = useState(false);
  const list = useRef<HTMLElement>(null);
  const visible = data.items.filter((pull) => matchesPullFilter(pull, search.filter));
  const external = (index: number) => {
    const pull = visible[index];
    if (pull)
      window.location.assign(
        forgejoUrl(app.forgejoUrl, { kind: "pull", owner: pull.owner, repo: pull.repo, number: pull.number }),
      );
  };
  useListKeys(list, { external, help: () => setHelp(true) });
  const owners = ownerChoices(
    viewer?.login ?? "",
    data.orgs,
    data.items.map((pull) => pull.owner),
    search.owner,
  );
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{m.nav_pulls()}</h1>
        <div className="ml-auto flex flex-wrap gap-2">
          <KeyboardHelp keys={listKeys()} open={help} setOpen={setHelp} button />
        </div>
      </div>
      <InboxNav search={search} owners={owners} />
      <div className="flex flex-col">
        <section
          ref={list}
          aria-label={GROUP_LABELS[search.group]()}
          className="overflow-hidden rounded-xl border border-border bg-surface"
        >
          {data.items.length > 0 ? (
            <PullQuickFilters
              pulls={data.items}
              active={search.filter}
              signedIn
              select={(filter) => navigate({ search: { ...search, filter } })}
            />
          ) : null}
          <IssueList
            issues={visible}
            showRepo
            pulls
            status={(pull) => <PullRowStatus pull={pull} />}
            empty={
              data.items.length > 0 ? (
                <EmptyState
                  icon={<ListFilter aria-hidden="true" />}
                  title={m.pulls_filter_empty()}
                  text={m.pulls_filter_empty_text()}
                />
              ) : (
                <EmptyState icon={<Inbox aria-hidden="true" />} title={m.inbox_empty()} text={m.inbox_empty_text()} />
              )
            }
          />
        </section>
        <Pagination
          page={data.page}
          total={data.total}
          limit={data.limit}
          link={(page) => ({ to: "/pulls", search: { ...search, page } })}
        />
      </div>
    </div>
  );
}
