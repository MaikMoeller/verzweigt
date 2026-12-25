import { useQuery } from "@tanstack/react-query";
import { Check, Milestone as MilestoneIcon, Tag } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { IssueSearch } from "~/lib/issue-search.ts";
import { m } from "~/paraglide/messages.js";
import { issueFiltersQuery } from "~/queries/issue-filters.ts";
import { LabelBadge } from "./IssueBits.tsx";
import { mutationErrorText } from "./mutation-error.ts";
import { Button } from "./ui/button.tsx";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

const BLOCKED_TEXT = { comma: m.issues_filter_label_comma, twice: m.issues_filter_label_twice };

type Filters = Pick<IssueSearch, "label" | "milestone">;

/** Auswahl nach Label und nach Meilenstein neben der Suche; die Liste lädt beim Öffnen */
export function IssueFilterMenus({
  repoKey,
  search,
  apply,
}: {
  repoKey: { owner: string; repo: string };
  search: Filters;
  apply: (filters: Partial<Filters>) => void;
}) {
  const [open, setOpen] = useState<keyof Filters | null>(null);
  const { data, error } = useQuery({ ...issueFiltersQuery(repoKey), enabled: open !== null });
  /** Das Gewählte noch einmal zu wählen, nimmt den Filter weg */
  const pick = (kind: keyof Filters, value: string) => {
    setOpen(null);
    apply({ [kind]: search[kind] === value ? "" : value });
  };
  const menu = (kind: keyof Filters) => ({
    open: open === kind,
    onOpenChange: (next: boolean) => setOpen(next ? kind : null),
    loading: data === undefined,
    error,
  });
  return (
    <>
      <FilterMenu {...menu("label")} icon={<Tag aria-hidden="true" />} label={m.issues_filter_label()}>
        {data?.labels.map((label) => (
          <CommandItem
            key={label.id}
            value={label.name}
            keywords={[label.description]}
            disabled={label.blocked !== null}
            onSelect={() => pick("label", label.name)}
          >
            <span className="flex min-w-0 flex-1">
              <LabelBadge label={label} />
            </span>
            {label.blocked ? <span className="text-xs">{BLOCKED_TEXT[label.blocked]()}</span> : null}
            <Chosen when={label.name === search.label} />
          </CommandItem>
        ))}
      </FilterMenu>
      <FilterMenu
        {...menu("milestone")}
        icon={<MilestoneIcon aria-hidden="true" />}
        label={m.issues_filter_milestone()}
      >
        {data?.milestones.map(({ title, state }) => (
          <CommandItem key={title} value={title} onSelect={() => pick("milestone", title)}>
            <span className="min-w-0 flex-1 truncate">{title}</span>
            {state === "closed" ? (
              <span className="text-xs text-muted-foreground">{m.issues_filter_milestone_closed()}</span>
            ) : null}
            <Chosen when={title === search.milestone} />
          </CommandItem>
        ))}
      </FilterMenu>
    </>
  );
}

const Chosen = ({ when }: { when: boolean }) =>
  when ? <Check role="img" aria-label={m.issues_filter_chosen()} className="size-4" /> : null;

function FilterMenu({
  open,
  onOpenChange,
  icon,
  label,
  loading,
  error,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: ReactNode;
  label: string;
  loading: boolean;
  error: Error | null;
  children: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          {icon}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" collisionPadding={16} aria-label={label}>
        <Command>
          <CommandInput placeholder={m.issues_filter_search()} aria-label={m.issues_filter_search()} />
          {/* Außerhalb der Liste: In einer listbox dürfen nur Einträge stehen */}
          {loading ? (
            <p role={error ? "alert" : "status"} className="px-3 py-6 text-center text-muted-foreground">
              {error ? mutationErrorText(error) : m.loading()}
            </p>
          ) : null}
          <CommandList label={label}>
            {!loading ? <CommandEmpty>{m.issues_filter_none()}</CommandEmpty> : null}
            {children}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
