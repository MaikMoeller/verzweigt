import { useQuery } from "@tanstack/react-query";
import { Link, type LinkProps } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { m } from "~/paraglide/messages.js";
import { waitingQuery } from "~/queries/index.ts";
import { OWN_PULLS_CHECKED, type Waiting } from "~/server/fns/dashboard.ts";
import { IssueList } from "./IssueList.tsx";
import { PullRowStatus } from "./pull/PullRowStatus.tsx";
import { Button } from "./ui/button.tsx";
import { Skeleton } from "./ui/skeleton.tsx";

/**
 * „Wartet auf dich“ über der Aktivität: angeforderte Reviews, eigene Pull Requests, die hängen, und zugewiesene
 * Issues, je Gruppe wenige Einträge mit Link zur ganzen Liste. Lädt nach; leere Gruppen fehlen.
 */
export function WaitingForYou() {
  const { data, isError, refetch } = useQuery(waitingQuery());
  return (
    <section aria-labelledby="waiting-heading" className="flex flex-col">
      <h2 id="waiting-heading" className="pb-3 font-semibold">
        {m.dashboard_waiting()}
      </h2>
      {data ? (
        <Groups data={data} />
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-deleted-foreground">{m.dashboard_waiting_failed()}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            {m.error_retry()}
          </Button>
        </div>
      ) : (
        <div aria-busy="true">
          <span role="status" className="sr-only">
            {m.loading()}
          </span>
          {/* Etwa eine Gruppe mit zwei Einträgen: Die Aktivität darunter soll beim Eintreffen wenig springen */}
          <Skeleton className="h-40 rounded-xl" />
        </div>
      )}
    </section>
  );
}

function Groups({ data }: { data: Waiting }) {
  const { reviews, broken, assigned } = data;
  if (reviews.items.length + broken.length + assigned.items.length === 0)
    return (
      <div className="flex flex-col gap-2 text-muted-foreground">
        <p className="flex items-center gap-2">
          <CircleCheck aria-hidden="true" className="size-4" />
          {m.dashboard_waiting_empty()}
        </p>
        {data.ownUnchecked ? <Unchecked /> : null}
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      {reviews.items.length > 0 ? (
        <Group title={m.dashboard_waiting_reviews()} count={reviews.total} all={{ to: "/pulls" }}>
          <IssueList issues={reviews.items} showRepo pulls status={(pull) => <PullRowStatus pull={pull} />} />
        </Group>
      ) : null}
      {broken.length > 0 ? (
        <Group title={m.dashboard_waiting_broken()} all={{ to: "/pulls", search: { group: "created" } }}>
          <IssueList issues={broken} showRepo pulls status={(pull) => <PullRowStatus pull={pull} />} />
        </Group>
      ) : null}
      {assigned.items.length > 0 ? (
        <Group
          title={m.dashboard_waiting_assigned()}
          count={assigned.total}
          all={{ to: "/issues", search: { filter: "assigned" } }}
        >
          <IssueList issues={assigned.items} showRepo />
        </Group>
      ) : null}
      {data.ownUnchecked ? <Unchecked /> : null}
    </div>
  );
}

/** Rote Prüfungen und Konflikte kosten je Pull Request mehrere Abfragen, deshalb zählen nur die neuesten */
function Unchecked() {
  return (
    <p className="text-muted-foreground">
      {m.dashboard_waiting_unchecked({ count: OWN_PULLS_CHECKED })}{" "}
      <Link to="/pulls" search={{ group: "created" }} className="underline">
        {m.dashboard_waiting_own_all()}
      </Link>
    </p>
  );
}

function Group({
  title,
  count,
  all,
  children,
}: {
  title: string;
  /** Wie viele es insgesamt sind, wenn Forgejo es zählt */
  count?: number;
  all: LinkProps;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <h3 className="font-medium">{title}</h3>
        {count !== undefined ? <span className="text-muted-foreground">{count}</span> : null}
        <Link {...all} className="ml-auto shrink-0 text-muted-foreground hover:text-foreground hover:underline">
          {m.dashboard_waiting_all()}
          <span className="sr-only">: {title}</span>
        </Link>
      </div>
      {children}
    </section>
  );
}
