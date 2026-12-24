import {
  CircleCheck,
  CircleDot,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  type LucideIcon,
  Milestone as MilestoneIcon,
  Tag,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/cn.ts";
import { labelColors } from "~/lib/label.ts";
import type { IssueSummary, Label } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";

/** Label in seiner Farbe aus Forgejo, Schrift schwarz oder weiß nach Kontrast (src/lib/label.ts) */
export function LabelBadge({
  label,
  className,
}: {
  label: Pick<Label, "name" | "color" | "description">;
  className?: string;
}) {
  const colors = labelColors(label.color);
  return (
    <span
      title={label.description || undefined}
      style={colors ?? undefined}
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-full px-2 py-px text-xs font-medium",
        colors ? "" : "border border-border text-subtle-foreground",
        className,
      )}
    >
      {label.name}
    </span>
  );
}

type Stateful = Pick<IssueSummary, "state" | "isPull" | "merged" | "draft">;

type StateLook = { icon: LucideIcon; label: string; text: string; badge: string };

/**
 * Zustand eines Issues oder Pull Requests: offen (hinzugefügt), Entwurf und geschlossenes Issue (gedämpft),
 * geschlossener Pull Request (gelöscht), gemergt (Akzent), wie die Farben in Forgejo.
 */
function stateLook(item: Stateful): StateLook {
  if (!item.isPull) {
    return item.state === "open"
      ? {
          icon: CircleDot,
          label: m.issue_state_open(),
          text: "text-added-foreground",
          badge: "bg-added text-added-foreground",
        }
      : {
          icon: CircleCheck,
          label: m.issue_state_closed(),
          text: "text-muted-foreground",
          badge: "bg-muted text-subtle-foreground",
        };
  }
  if (item.merged)
    return {
      icon: GitMerge,
      label: m.pull_state_merged(),
      text: "text-accent",
      badge: "bg-accent text-accent-foreground",
    };
  if (item.state === "closed")
    return {
      icon: GitPullRequestClosed,
      label: m.issue_state_closed(),
      text: "text-deleted-foreground",
      badge: "bg-deleted text-deleted-foreground",
    };
  if (item.draft)
    return {
      icon: GitPullRequestDraft,
      label: m.pull_state_draft(),
      text: "text-muted-foreground",
      badge: "bg-muted text-subtle-foreground",
    };
  return {
    icon: GitPullRequest,
    label: m.issue_state_open(),
    text: "text-added-foreground",
    badge: "bg-added text-added-foreground",
  };
}

/** Zustand als Symbol in Listen, mit Text für Screenreader */
export function IssueStateIcon({ item, className }: { item: Stateful; className?: string }) {
  const look = stateLook(item);
  return <look.icon role="img" aria-label={look.label} className={cn("size-4 shrink-0", look.text, className)} />;
}

/** Zustand als Kennzeichen im Kopf eines Issues oder Pull Requests */
export function IssueStateBadge({ item }: { item: Stateful }) {
  const look = stateLook(item);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium", look.badge)}>
      <look.icon aria-hidden="true" className="size-4" />
      {look.label}
    </span>
  );
}

/** Gesetzter Filter über der Liste: Label, Meilenstein oder Person mit Namen */
const FILTER_ICONS = { label: Tag, milestone: MilestoneIcon, person: UserRound };

export function FilterChip({ text, kind }: { text: string; kind: keyof typeof FILTER_ICONS }) {
  const Icon = FILTER_ICONS[kind];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-px text-xs font-medium">
      <Icon aria-hidden="true" className="size-3.5" />
      {text}
    </span>
  );
}

type FilterValues = { label: string; milestone: string; author: string; assignee: string };

/** Gesetzte Filter für IssuesBrowser: Label, Meilenstein, Autor und Zuständige, je mit Knopf zum Entfernen */
export function activeFilters(
  search: FilterValues,
  go: (next: Partial<FilterValues> & { page: number }) => void,
): { key: string; name: string; label: ReactNode; remove: () => void }[] {
  const chips = [
    { key: "label", kind: "label", text: search.label },
    { key: "milestone", kind: "milestone", text: search.milestone },
    { key: "author", kind: "person", text: search.author && m.issues_filter_author({ login: search.author }) },
    { key: "assignee", kind: "person", text: search.assignee && m.issues_filter_assignee({ login: search.assignee }) },
  ] as const;
  return chips
    .filter((chip) => chip.text)
    .map(({ key, kind, text }) => ({
      key,
      name: text,
      label: <FilterChip kind={kind} text={text} />,
      remove: () => go({ [key]: "", page: 1 }),
    }));
}
