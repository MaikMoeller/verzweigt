import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Search } from "lucide-react";
import { type KeyboardEvent, useDeferredValue, useState } from "react";
import { FILE_INDEX_LIMIT, matchFiles } from "~/lib/file-finder.ts";
import { joinSplat } from "~/lib/paths.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";
import { fileIndexQuery } from "~/queries/index.ts";
import { KBD } from "./KeyboardHelp.tsx";
import { useRepoKeys } from "./repo-keys.ts";
import { Button } from "./ui/button.tsx";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./ui/command.tsx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog.tsx";

/** So viele Treffer stehen in der Liste; mehr grenzt die Eingabe ein */
const SHOWN = 50;

/**
 * Dateisuche über das ganze Repo (`t`), steht nur, solange sie offen ist: lädt die Pfade beim ersten Öffnen, Enter
 * öffnet die Datei im selben Ref.
 */
export function FileFinder({
  owner,
  repo,
  gitRef,
  close,
}: {
  owner: string;
  repo: string;
  gitRef: string;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const deferred = useDeferredValue(query);
  const navigate = useNavigate();
  const index = useQuery(fileIndexQuery({ owner, repo, ref: gitRef }));
  const files = index.data?.files ?? [];
  const { items, total } = matchFiles(files, deferred, SHOWN);
  // Ohne eigenes Filtern hält cmdk die Auswahl auch, wenn die Zeile verschwindet; dann gilt der erste Treffer
  const active = items.includes(selected) ? selected : (items[0] ?? "");
  const go = (path: string) => {
    close();
    void navigate({ to: "/$owner/$repo/blob/$", params: { owner, repo, _splat: joinSplat(gitRef, path) } });
  };
  /** Die Liste hinkt der Eingabe nach; Enter öffnet dann den ersten Treffer des Getippten, nicht den der alten Liste */
  const openTyped = (event: KeyboardEvent) => {
    // Enter bestätigt auch eine IME-Eingabe (Japanisch, Chinesisch); Safari meldet das nur mit keyCode 229, wie in cmdk
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (event.key !== "Enter" || composing || deferred === query) return;
    event.preventDefault();
    const [first] = matchFiles(files, query, 1).items;
    if (first) go(first);
  };
  const note = "px-3 py-2 text-xs text-muted-foreground";
  const number = (value: number) => value.toLocaleString(getLocale());
  return (
    <Dialog open onOpenChange={(open) => open || close()}>
      <DialogContent>
        <DialogTitle className="sr-only">{m.finder_title()}</DialogTitle>
        <DialogDescription className="sr-only">{m.finder_description({ ref: gitRef })}</DialogDescription>
        <Command
          shouldFilter={false}
          label={m.finder_title()}
          value={active}
          onValueChange={setSelected}
          onKeyDown={openTyped}
        >
          <CommandInput value={query} onValueChange={setQuery} placeholder={m.finder_placeholder()} />
          <CommandList>
            <CommandEmpty>
              {index.isError ? m.finder_error() : index.data ? m.finder_empty() : m.loading()}
            </CommandEmpty>
            {items.map((path) => {
              const slash = path.lastIndexOf("/") + 1;
              return (
                <CommandItem key={path} value={path} onSelect={() => go(path)}>
                  <FileText aria-hidden="true" />
                  <span className="truncate">
                    <span className="text-muted-foreground">{path.slice(0, slash)}</span>
                    {path.slice(slash)}
                  </span>
                </CommandItem>
              );
            })}
          </CommandList>
          {total > items.length ? (
            <p className={note}>{m.finder_more({ shown: number(items.length), total: number(total) })}</p>
          ) : null}
          {index.data?.truncated ? (
            <p className={note}>{m.finder_truncated({ count: number(FILE_INDEX_LIMIT) })}</p>
          ) : null}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

/** Knopf neben der Ref-Auswahl: dieselbe Suche wie `t`, auch ohne Tastatur */
export function GoToFile() {
  const { openFinder } = useRepoKeys();
  return (
    <Button variant="outline" size="sm" onClick={openFinder}>
      <Search aria-hidden="true" />
      {m.finder_title()}
      <kbd className={`${KBD} max-md:hidden`}>t</kbd>
    </Button>
  );
}
