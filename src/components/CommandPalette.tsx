import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { BookMarked, Compass, GitCommitHorizontal, Monitor, Moon, Plus, Sun, Tag } from "lucide-react";
import { type ReactNode, useDeferredValue, useState } from "react";
import { applyMode, type Mode, readRecent } from "~/lib/preferences.ts";
import { m } from "~/paraglide/messages.js";
import { repoSearchQuery, viewerQuery } from "~/queries/index.ts";
import { usePalette } from "./palette-context.ts";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./ui/command.tsx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog.tsx";

type Action = { id: string; label: string; icon: ReactNode; run: () => void };

const matches = (label: string, query: string) => label.toLowerCase().includes(query.trim().toLowerCase());

/** Zu Seiten springen, Repos der Instanz suchen, hell und dunkel umschalten; geladen von LazyPalette */
export function CommandPalette() {
  const { open, setOpen } = usePalette();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim());
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { owner?: string; repo?: string };
  const repos = useQuery({ ...repoSearchQuery({ q: deferred, limit: 8 }), enabled: open && deferred.length > 0 });

  const close = (run: () => void) => () => {
    setOpen(false);
    setQuery("");
    run();
  };
  const goRepo = (owner: string, repo: string) => navigate({ to: "/$owner/$repo", params: { owner, repo } });
  const { data: viewer } = useQuery(viewerQuery());
  const mode = (value: Mode) => () => applyMode(value);

  const pages: Action[] = [
    { id: "explore", label: m.nav_explore(), icon: <Compass />, run: () => navigate({ to: "/" }) },
  ];
  if (viewer)
    pages.push({ id: "new-repo", label: m.repo_new(), icon: <Plus />, run: () => navigate({ to: "/repo/create" }) });
  if (params.owner && params.repo) {
    const repoParams = { owner: params.owner, repo: params.repo };
    pages.push(
      {
        id: "code",
        label: m.repo_tab_code(),
        icon: <BookMarked />,
        run: () => navigate({ to: "/$owner/$repo", params: repoParams }),
      },
      {
        id: "commits",
        label: m.repo_tab_commits(),
        icon: <GitCommitHorizontal />,
        run: () => navigate({ to: "/$owner/$repo/commits/$", params: { ...repoParams, _splat: "" } }),
      },
      {
        id: "releases",
        label: m.repo_tab_releases(),
        icon: <Tag />,
        run: () => navigate({ to: "/$owner/$repo/releases", params: repoParams }),
      },
    );
  }
  const settings: Action[] = [
    { id: "light", label: m.palette_mode_light(), icon: <Sun />, run: mode("light") },
    { id: "dark", label: m.palette_mode_dark(), icon: <Moon />, run: mode("dark") },
    { id: "system", label: m.palette_mode_system(), icon: <Monitor />, run: mode("system") },
  ];
  const recent = deferred ? [] : open ? readRecent() : [];
  const group = (heading: string, actions: Action[]) => {
    const visible = actions.filter((action) => matches(action.label, query));
    if (visible.length === 0) return null;
    return (
      <CommandGroup heading={heading}>
        {visible.map((action) => (
          <CommandItem key={action.id} value={action.id} onSelect={close(action.run)}>
            {action.icon}
            {action.label}
          </CommandItem>
        ))}
      </CommandGroup>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-describedby="palette-description">
        <DialogTitle className="sr-only">{m.palette_title()}</DialogTitle>
        <DialogDescription id="palette-description" className="sr-only">
          {m.palette_description()}
        </DialogDescription>
        <Command shouldFilter={false} label={m.palette_title()}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={m.palette_placeholder()} />
          <CommandList>
            <CommandEmpty>{repos.isFetching ? m.loading() : m.palette_empty()}</CommandEmpty>
            {repos.data && repos.data.items.length > 0 ? (
              <CommandGroup heading={m.palette_repositories()}>
                {repos.data.items.map((repo) => (
                  <CommandItem
                    key={`${repo.owner}/${repo.name}`}
                    value={`repo:${repo.owner}/${repo.name}`}
                    onSelect={close(() => goRepo(repo.owner, repo.name))}
                  >
                    <BookMarked />
                    <span className="truncate">
                      <span className="text-muted-foreground">{repo.owner}/</span>
                      {repo.name}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {recent.length > 0 ? (
              <CommandGroup heading={m.sidebar_recent()}>
                {recent.map((fullName) => {
                  const [owner = "", repo = ""] = fullName.split("/");
                  return (
                    <CommandItem
                      key={fullName}
                      value={`recent:${fullName}`}
                      onSelect={close(() => goRepo(owner, repo))}
                    >
                      <BookMarked />
                      {fullName}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
            {group(m.palette_pages(), pages)}
            {group(m.palette_settings(), settings)}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
