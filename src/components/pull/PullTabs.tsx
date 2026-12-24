import { Link, useMatchRoute } from "@tanstack/react-router";
import { FileDiff, GitCommitHorizontal, MessageSquare } from "lucide-react";
import { cn } from "~/lib/cn.ts";
import type { Pull } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";

const TAB = "flex items-center gap-2 border-b-2 px-1 pb-2.5 text-[13.5px] whitespace-nowrap transition-colors";

/** Unterhaltung, Commits und Dateien eines Pull Requests, je eine eigene Adresse */
export function PullTabs({ owner, repo, pull }: { owner: string; repo: string; pull: Pull }) {
  const matchRoute = useMatchRoute();
  const params = { owner, repo, number: String(pull.number) };
  const tabs = [
    {
      key: "conversation",
      to: "/$owner/$repo/pulls/$number",
      icon: MessageSquare,
      label: m.pull_tab_conversation(),
      count: pull.comments,
    },
    {
      key: "commits",
      to: "/$owner/$repo/pulls/$number/commits",
      icon: GitCommitHorizontal,
      label: m.pull_tab_commits(),
      count: 0,
    },
    {
      key: "files",
      to: "/$owner/$repo/pulls/$number/files",
      icon: FileDiff,
      label: m.pull_tab_files(),
      count: pull.changedFiles,
    },
  ] as const;
  return (
    <nav aria-label={m.pull_tabs_label()} className="-mb-px flex gap-4 overflow-x-auto border-b border-border sm:gap-6">
      {tabs.map((tab) => {
        const active = Boolean(matchRoute({ to: tab.to, params }));
        return (
          <Link
            key={tab.key}
            to={tab.to}
            params={params}
            // Sonst markiert der Router „Unterhaltung“ auch auf den anderen Tabs als aktuell
            activeOptions={{ exact: true }}
            aria-current={active ? "page" : undefined}
            className={cn(
              TAB,
              active
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <tab.icon aria-hidden="true" className="hidden size-4 sm:block" />
            {tab.label}
            {tab.count > 0 ? (
              <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">{tab.count}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
