import type { Issue, IssueSummary, Label, Milestone, Person, TimelineItem, TimelineKind } from "../lib/types.ts";
import type { components } from "./forgejo/schema.gen.ts";

/**
 * Übersetzt Issues, Labels, Meilensteine und die Timeline von Forgejo in die Typen der Oberfläche. Die Arten der
 * Timeline heißen wie in models/issues/comment.go (commentStrings); ein Label-Eintrag mit Inhalt „1“ heißt
 * hinzugefügt (models/issues/issue_label.go), sonst entfernt.
 */

type S = components["schemas"];

export const toPerson = (user: S["User"] | undefined | null): Person => ({
  login: user?.login ?? "",
  avatar: user?.avatar_url ?? "",
});

/** Personen nach Login sortiert, ohne Einträge ohne Namen */
export const sortedPersons = (users: S["User"][]): Person[] =>
  users
    .map(toPerson)
    .filter((person) => person.login !== "")
    .sort((a, b) => a.login.localeCompare(b.login));

/** Die Zuständigen mit oder ohne diese Person */
export const withAssignee = (current: string[], login: string, assigned: boolean): string[] => [
  ...current.filter((other) => other !== login),
  ...(assigned ? [login] : []),
];

export const toLabel = (label: S["Label"]): Label => ({
  id: label.id ?? 0,
  name: label.name ?? "",
  color: label.color ?? "",
  description: label.description ?? "",
  exclusive: label.exclusive ?? false,
});

export const toMilestone = (milestone: S["Milestone"]): Milestone => ({
  id: milestone.id ?? 0,
  title: milestone.title ?? "",
  description: milestone.description ?? "",
  state: milestone.state === "closed" ? "closed" : "open",
  openIssues: milestone.open_issues ?? 0,
  closedIssues: milestone.closed_issues ?? 0,
  dueOn: milestone.due_on ?? "",
  closedAt: milestone.closed_at ?? "",
});

/** Owner und Name aus der Adresse eines Issues, falls `repository` fehlt (Suche über alle Repos) */
export function repoOf(issue: S["Issue"]): { owner: string; repo: string } {
  if (issue.repository?.owner && issue.repository.name)
    return { owner: issue.repository.owner, repo: issue.repository.name };
  const match = /\/repos\/([^/]+)\/([^/]+)\/issues\//.exec(issue.url ?? "");
  return { owner: match?.[1] ?? "", repo: match?.[2] ?? "" };
}

export const toIssueSummary = (issue: S["Issue"]): IssueSummary => ({
  ...repoOf(issue),
  number: issue.number ?? 0,
  title: issue.title ?? "",
  state: issue.state === "closed" ? "closed" : "open",
  author: toPerson(issue.user),
  labels: (issue.labels ?? []).map(toLabel),
  milestone: issue.milestone ? { id: issue.milestone.id ?? 0, title: issue.milestone.title ?? "" } : null,
  assignees: (issue.assignees ?? []).map(toPerson),
  comments: issue.comments ?? 0,
  isPull: Boolean(issue.pull_request),
  merged: issue.pull_request?.merged ?? false,
  draft: issue.pull_request?.draft ?? false,
  createdAt: issue.created_at ?? "",
  updatedAt: issue.updated_at ?? "",
  closedAt: issue.closed_at ?? "",
});

/** Issue mit Rohtext; das HTML setzt der Aufrufer nach dem Rendern */
export const toIssue = (issue: S["Issue"]): Issue => ({
  ...toIssueSummary(issue),
  body: issue.body ?? "",
  bodyHtml: "",
  locked: issue.is_locked ?? false,
  pinned: (issue.pin_order ?? 0) > 0,
  dueOn: issue.due_date ?? "",
});

const KINDS: Record<string, TimelineKind> = {
  comment: "comment",
  close: "close",
  reopen: "reopen",
  label: "label", // i18n-ignore: Typ in der API
  milestone: "milestone",
  assignees: "assignee",
  change_title: "title",
  added_deadline: "due_date",
  modified_deadline: "due_date",
  removed_deadline: "due_date",
  lock: "lock",
  unlock: "lock",
  pin: "pin",
  unpin: "pin",
  add_dependency: "dependency",
  remove_dependency: "dependency",
  commit_ref: "commit_ref",
  issue_ref: "issue_ref",
  pull_ref: "issue_ref",
  comment_ref: "issue_ref",
  review: "review",
  pull_push: "push",
  merge_pull: "merge",
  pull_scheduled_merge: "auto_merge",
  pull_cancel_scheduled_merge: "auto_merge",
};

/** Inhalt eines Pushs in einen Pull Request (PushActionContent in models/issues/comment.go) */
export function pushContent(body: string | undefined): { commits: string[]; forcePush: boolean } {
  try {
    const parsed = JSON.parse(body ?? "") as { commit_ids?: unknown; is_force_push?: unknown };
    const commits = Array.isArray(parsed.commit_ids)
      ? parsed.commit_ids.filter((id): id is string => typeof id === "string")
      : [];
    return { commits, forcePush: parsed.is_force_push === true };
  } catch {
    return { commits: [], forcePush: false };
  }
}

/** Ob ein Label, eine Zuständige, eine Frist, eine Sperre oder ein Pin dazukam oder ein Auto-Merge geplant (statt abgebrochen) wurde */
function addedOf(kind: TimelineKind, item: S["TimelineComment"]): boolean {
  if (kind === "label") return item.body === "1";
  if (kind === "auto_merge") return item.type === "pull_scheduled_merge";
  if (kind === "due_date") return item.type !== "removed_deadline";
  if (kind === "lock" || kind === "pin") return item.type === kind;
  if (kind === "dependency") return item.type === "add_dependency";
  return !item.removed_assignee;
}

/**
 * Ein Eintrag der Timeline oder null für Arten, die Verzweigt nicht zeigt (Zeiterfassung, Projekte;
 * Zeilenkommentare kommen mit ihrem Review); die stehen weiter in Forgejo. `bodyHtml` setzt der Aufrufer nach dem
 * Rendern.
 */
export function toTimelineItem(item: S["TimelineComment"]): TimelineItem | null {
  const kind = KINDS[item.type ?? ""];
  if (!kind) return null;
  if (kind === "label" && !item.label) return null;
  const ref = item.ref_issue ?? item.dependent_issue;
  const refRepo = ref ? repoOf(ref) : null;
  const push = kind === "push" ? pushContent(item.body) : { commits: [], forcePush: false };
  return {
    id: item.id ?? 0,
    kind,
    actor: toPerson(item.user),
    createdAt: item.created_at ?? "",
    updatedAt: item.updated_at ?? "",
    body: kind === "comment" || kind === "review" || kind === "lock" ? (item.body ?? "") : "",
    bodyHtml: "",
    label: item.label ? toLabel(item.label) : null,
    added: addedOf(kind, item),
    milestone: item.milestone?.title ?? "",
    oldMilestone: item.old_milestone?.title ?? "",
    assignee: item.assignee ? toPerson(item.assignee) : null,
    oldTitle: item.old_title ?? "",
    newTitle: item.new_title ?? "",
    commitSha: item.ref_commit_sha ?? "",
    ref:
      ref && refRepo
        ? { ...refRepo, number: ref.number ?? 0, title: ref.title ?? "", isPull: Boolean(ref.pull_request) }
        : null,
    reviewId: item.review_id ?? 0,
    ...push,
  };
}

/** Labels als Komma-Liste für die Suche von Forgejo, ohne leere Einträge */
export const labelQuery = (labels: string[]) => labels.filter(Boolean).join(",") || undefined;

/** Die Timeline ohne Ereignisse, die Verzweigt nicht zeigt; ein Issue ohne Ereignisse liefert Forgejo als null */
export function toTimeline(items: S["TimelineComment"][] | null | undefined): TimelineItem[] {
  return (items ?? []).map(toTimelineItem).filter((item): item is TimelineItem => item !== null);
}
