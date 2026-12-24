import { Link, useMatchRoute } from "@tanstack/react-router";
import {
  BookMarked,
  CircleDot,
  CirclePlay,
  GitCommitHorizontal,
  GitPullRequest,
  type LucideIcon,
  Settings,
  Tag,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "~/lib/cn.ts";
import { formatCount } from "~/lib/format.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";

const TAB = "flex items-center gap-2 border-b-2 px-1 pb-2.5 text-[13.5px] whitespace-nowrap transition-colors";

/**
 * Tabs unter dem Repo-Kopf; Issues, Pull Requests und Actions nur, wenn das Repo sie in Forgejo hat, die Einstellungen
 * nur für Admins des Repos
 */
export function RepoTabs({ repo }: { repo: Repo }) {
  const locale = getLocale();
  const params = { owner: repo.owner, repo: repo.name };
  const tabs = useTabs(repo);
  const nav = useRef<HTMLElement>(null);
  const activeKey = tabs.find((tab) => tab.active)?.key;
  // Auf dem Telefon den aktiven Tab in die Mitte rücken; scrollIntoView verschöbe dabei auch die Seite
  useEffect(() => {
    const list = nav.current;
    const tab = list?.querySelector<HTMLElement>(`[data-tab="${activeKey}"]`);
    if (!list || !tab) return;
    const [view, target] = [list.getBoundingClientRect(), tab.getBoundingClientRect()];
    list.scrollLeft += target.left - view.left - (view.width - target.width) / 2;
  }, [activeKey]);
  return (
    <nav ref={nav} aria-label={m.repo_tabs_label()} className="-mb-px flex gap-6 overflow-x-auto">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          data-tab={tab.key}
          to={tab.to}
          params={{ ...params, _splat: repo.defaultBranch }}
          // Sonst markiert der Router „Code“ auf jeder Unterseite als aktuell
          activeOptions={{ exact: true }}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            TAB,
            tab.active
              ? "border-foreground font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <tab.icon aria-hidden="true" className="size-4" />
          {tab.label}
          {tab.count > 0 ? (
            <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
              {formatCount(tab.count, locale)}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

type TabDef = {
  key: string;
  label: string;
  icon: LucideIcon;
  to: "/$owner/$repo" | `/$owner/$repo/${"issues" | "pulls" | "actions" | "commits/$" | "releases" | "settings"}`;
  count: number;
  shown: boolean;
};

/** Die Tabs des Repos in ihrer Reihenfolge, mit dem aktiven; Code ist aktiv, wenn es kein anderer ist */
function useTabs(repo: Repo) {
  const matchRoute = useMatchRoute();
  const base = "/$owner/$repo";
  const active: Record<string, boolean> = {
    commits: Boolean(matchRoute({ to: `${base}/commits/$`, fuzzy: true }) || matchRoute({ to: `${base}/commit/$sha` })),
    issues: Boolean(
      matchRoute({ to: `${base}/issues`, fuzzy: true }) ||
        matchRoute({ to: `${base}/milestones` }) ||
        matchRoute({ to: `${base}/labels` }),
    ),
    pulls: Boolean(matchRoute({ to: `${base}/pulls`, fuzzy: true })),
    releases: Boolean(matchRoute({ to: `${base}/releases`, fuzzy: true })),
    actions: Boolean(matchRoute({ to: `${base}/actions`, fuzzy: true })),
    settings: Boolean(matchRoute({ to: `${base}/settings`, fuzzy: true })),
  };
  const defs: TabDef[] = [
    { key: "code", label: m.repo_tab_code(), icon: BookMarked, to: base, count: 0, shown: true },
    {
      key: "issues",
      label: m.repo_tab_issues(),
      icon: CircleDot,
      to: `${base}/issues`,
      count: repo.openIssues,
      shown: repo.hasIssues,
    },
    {
      key: "pulls",
      label: m.repo_tab_pulls(),
      icon: GitPullRequest,
      to: `${base}/pulls`,
      count: repo.openPulls,
      shown: repo.hasPulls,
    },
    {
      key: "actions",
      label: m.repo_tab_actions(),
      icon: CirclePlay,
      to: `${base}/actions`,
      count: 0,
      shown: repo.hasActions,
    },
    {
      key: "commits",
      label: m.repo_tab_commits(),
      icon: GitCommitHorizontal,
      to: `${base}/commits/$`,
      count: 0,
      shown: true,
    },
    {
      key: "releases",
      label: m.repo_tab_releases(),
      icon: Tag,
      to: `${base}/releases`,
      count: repo.releases,
      shown: true,
    },
    {
      key: "settings",
      label: m.repo_tab_settings(),
      icon: Settings,
      to: `${base}/settings`,
      count: 0,
      shown: repo.canAdmin,
    },
  ];
  const onOther = Object.values(active).some(Boolean);
  return defs
    .filter((tab) => tab.shown)
    .map((tab) => ({ ...tab, active: tab.key === "code" ? !onOther : (active[tab.key] ?? false) }));
}
