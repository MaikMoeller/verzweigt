import { Link, useMatchRoute } from "@tanstack/react-router";
import { Archive, BookMarked, GitFork, Globe, Lock } from "lucide-react";
import { cn } from "~/lib/cn.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { CloneButton } from "./CloneButton.tsx";
import { RepoSocialButtons } from "./RepoSocialButtons.tsx";
import { RepoTabs } from "./RepoTabs.tsx";
import { TransferNotice } from "./settings/TransferNotice.tsx";
import { Badge } from "./ui/badge.tsx";

/**
 * Kopf eines Repos: Pfad, Kennzeichen, Beobachten, Stern, Forks, Klonen und Tabs. Auf dem Telefon stehen die Knöpfe nur auf der
 * Startseite des Repos, sonst schöben sie auf jeder Seite den Inhalt nach unten.
 */
export function RepoHeader({ repo }: { repo: Repo }) {
  const params = { owner: repo.owner, repo: repo.name };
  const isHome = Boolean(useMatchRoute()({ to: "/$owner/$repo" }));
  return (
    <header className="flex flex-col gap-4 border-b border-border px-6 pt-6 md:px-9">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex min-w-0 items-center gap-1.5 text-xl tracking-tight">
          <BookMarked aria-hidden="true" className="size-5 text-muted-foreground" />
          <Link to="/$owner" params={{ owner: repo.owner }} className="text-muted-foreground hover:underline">
            {repo.owner}
          </Link>
          <span className="text-muted-foreground" aria-hidden="true">
            /
          </span>
          <Link to="/$owner/$repo" params={params} className="truncate font-semibold hover:underline">
            {repo.name}
          </Link>
        </h1>
        <RepoBadges repo={repo} />
        <div className={cn("ml-auto flex-wrap items-center gap-2 md:flex", isHome ? "flex" : "hidden")}>
          <RepoSocialButtons repo={repo} />
          {repo.empty ? null : <CloneButton https={repo.cloneUrl} ssh={repo.sshUrl} />}
        </div>
      </div>
      {repo.mirror && repo.originalUrl ? (
        <p className="-mt-2 text-muted-foreground">
          {m.repo_mirror_of()}{" "}
          <a
            href={repo.originalUrl}
            rel="noopener noreferrer nofollow"
            className="text-foreground underline-offset-2 hover:underline"
          >
            {repo.originalUrl.replace(/^https?:\/\//, "")}
          </a>
        </p>
      ) : null}
      {repo.parent ? (
        <p className="-mt-2 text-muted-foreground">
          {m.repo_fork_of()}{" "}
          <Link
            to="/$owner/$repo"
            params={{ owner: repo.parent.split("/")[0] ?? "", repo: repo.parent.split("/")[1] ?? "" }}
            className="text-foreground underline-offset-2 hover:underline"
          >
            {repo.parent}
          </Link>
        </p>
      ) : null}
      {repo.transfer && (repo.transfer.canAnswer || repo.canAdmin) ? <TransferNotice repo={repo} /> : null}
      <RepoTabs repo={repo} />
    </header>
  );
}

function RepoBadges({ repo }: { repo: Repo }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {repo.private ? (
        <Badge>
          <Lock aria-hidden="true" className="size-3" />
          {m.repo_private()}
        </Badge>
      ) : (
        <Badge>
          <Globe aria-hidden="true" className="size-3" />
          {m.repo_public()}
        </Badge>
      )}
      {repo.mirror ? <Badge variant="accent">{m.repo_mirror()}</Badge> : null}
      {repo.fork ? (
        <Badge>
          <GitFork aria-hidden="true" className="size-3" />
          {m.repo_fork()}
        </Badge>
      ) : null}
      {repo.archived ? (
        <Badge variant="warning">
          <Archive aria-hidden="true" className="size-3" />
          {m.repo_archived()}
        </Badge>
      ) : null}
    </span>
  );
}
