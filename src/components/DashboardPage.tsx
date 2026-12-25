import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Lock, Plus } from "lucide-react";
import { cn } from "~/lib/cn.ts";
import { m } from "~/paraglide/messages.js";
import { dashboardQuery, viewerQuery } from "~/queries/index.ts";
import { ActivityList } from "./ActivityList.tsx";
import { Avatar } from "./Avatar.tsx";
import { Pagination } from "./Pagination.tsx";
import { buttonVariants } from "./ui/button.tsx";
import { WaitingForYou } from "./WaitingForYou.tsx";

function SideList({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="px-1 pb-1 text-xs font-medium text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const SIDE_LINK = "flex min-w-0 items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-muted";

/** Startseite nach der Anmeldung: was auf die Person wartet (nur auf der ersten Seite), Aktivität, eigene Repos und Organisationen */
export function DashboardPage({ page }: { page: number }) {
  const { data } = useSuspenseQuery(dashboardQuery({ page }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  return (
    <div className="flex flex-col gap-7 px-6 pt-7 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{m.dashboard_title()}</h1>
          <p className="mt-1 text-muted-foreground">
            {m.dashboard_subtitle({ name: viewer?.fullName || viewer?.login || "" })}
          </p>
        </div>
        <Link to="/repo/create" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "sm:ml-auto")}>
          <Plus aria-hidden="true" />
          {m.repo_new()}
        </Link>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex flex-col gap-8">
          {page === 1 ? <WaitingForYou /> : null}
          <section aria-labelledby="activity-heading" className="flex flex-col">
            <h2 id="activity-heading" className="pb-3 font-semibold">
              {m.dashboard_activity()}
            </h2>
            <div className="rounded-xl border border-border bg-surface">
              <ActivityList items={data.feed.items} />
            </div>
            <Pagination
              page={data.feed.page}
              total={data.feed.total}
              limit={data.feed.limit}
              link={(next) => ({ to: "/", search: { page: next } })}
            />
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          <SideList title={m.dashboard_repositories()}>
            {data.repos.length === 0 ? (
              <p className="px-1 text-muted-foreground">{m.repos_empty()}</p>
            ) : (
              data.repos.map((repo) => (
                <Link
                  key={`${repo.owner}/${repo.name}`}
                  to="/$owner/$repo"
                  params={{ owner: repo.owner, repo: repo.name }}
                  className={SIDE_LINK}
                >
                  <Avatar name={repo.name} size={20} square />
                  <span className="truncate">
                    <span className="text-muted-foreground">{repo.owner}/</span>
                    {repo.name}
                  </span>
                  {repo.private ? (
                    <Lock aria-label={m.repo_private()} className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
                  ) : null}
                </Link>
              ))
            )}
          </SideList>
          {data.orgs.length > 0 ? (
            <SideList title={m.dashboard_organizations()}>
              {data.orgs.map((org) => (
                <Link key={org.login} to="/$owner" params={{ owner: org.login }} className={SIDE_LINK}>
                  <Avatar src={org.avatar} name={org.login} size={20} square />
                  <span className="truncate">{org.fullName || org.login}</span>
                </Link>
              ))}
            </SideList>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
