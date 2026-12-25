import { CheckCheck, ChevronDown } from "lucide-react";
import type { Notification } from "~/lib/notification-types.ts";
import { m } from "~/paraglide/messages.js";
import { Button } from "./ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";

type RepoKey = { owner: string; repo: string };

/** Die Repos mit Ungelesenem unter den geladenen Benachrichtigungen, jedes einmal, nach Namen */
function unreadRepos(items: Notification[]): RepoKey[] {
  const unread = items.filter((item) => item.unread && item.owner && item.repo);
  const byName = new Map(unread.map(({ owner, repo }) => [`${owner}/${repo}`, { owner, repo }]));
  return [...byName].sort(([a], [b]) => a.localeCompare(b)).map(([, key]) => key);
}

/** Menü „Repo als gelesen markieren“: ein Eintrag je Repo der Seite, markiert alle seine ungelesenen Benachrichtigungen */
export function MarkRepoRead({
  items,
  pending,
  onMark,
}: {
  items: Notification[];
  pending: boolean;
  onMark: (repo: RepoKey) => void;
}) {
  const repos = unreadRepos(items);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={pending || repos.length === 0}>
          {m.notifications_mark_repo()}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto"
      >
        <DropdownMenuLabel>{m.notifications_mark_repo_menu()}</DropdownMenuLabel>
        {repos.map((key) => (
          <DropdownMenuItem key={`${key.owner}/${key.repo}`} onSelect={() => onMark(key)}>
            <CheckCheck aria-hidden="true" />
            <span className="truncate">
              {key.owner}/{key.repo}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
