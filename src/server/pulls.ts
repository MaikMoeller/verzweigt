import { hunkEndLine } from "../lib/diff.ts";
import { isWaitingOn, officialApprovals, reviewStatus } from "../lib/pull-filters.ts";
import type { PullRef, PullSignals, PullSummary } from "../lib/pull-list-types.ts";
import type {
  Branch,
  Check,
  CheckState,
  Pull,
  Review,
  ReviewComment,
  ReviewState,
  ReviewThread,
} from "../lib/types.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { toLabel, toPerson } from "./issues.ts";

/** Übersetzt Pull Requests, Reviews, Zeilenkommentare und Prüfungen von Forgejo in die Typen der Oberfläche */

type S = components["schemas"];

/**
 * Ist der Branch gelöscht, setzt Forgejo `ref` auf refs/pull/N/head; der Name steht dann nur noch in `label`
 * (services/convert/pull.go). Ohne Repo ist der Fork gelöscht.
 */
export function toBranch(branch: S["PRBranchInfo"] | undefined): Branch {
  const ref = branch?.ref ?? "";
  const deleted = ref.startsWith("refs/pull/");
  return {
    owner: branch?.repo?.owner?.login ?? "",
    repo: branch?.repo?.name ?? "",
    ref: deleted ? (branch?.label ?? ref) : ref,
    sha: branch?.sha ?? "",
    exists: !deleted && Boolean(branch?.repo),
  };
}

/** Die Teile eines Pull Requests, die ein Issue nicht hat */
export const toPullParts = (pull: S["PullRequest"]): Omit<Pull, keyof import("../lib/types.ts").Issue> => ({
  head: toBranch(pull.head),
  base: toBranch(pull.base),
  mergedAt: pull.merged_at ?? "",
  mergedBy: pull.merged_by ? toPerson(pull.merged_by) : null,
  mergeable: pull.mergeable ?? false,
  mergeCommitSha: pull.merge_commit_sha ?? "",
  additions: pull.additions ?? 0,
  deletions: pull.deletions ?? 0,
  changedFiles: pull.changed_files ?? 0,
});

/**
 * Was die Liste je offenem Pull Request zusätzlich lädt: kombinierter Status des Kopf-Commits, Reviews und die
 * Pflicht-Zustimmungen des Ziel-Branches
 */
export type PullDetails = { checks: CheckState | ""; reviews: Review[]; requiredApprovals: number };

/** Womit sich Prüfungen und Reviews eines offenen Pull Requests laden lassen */
export const toPullRef = (pull: S["PullRequest"]): PullRef => ({
  number: pull.number ?? 0,
  sha: pull.head?.sha ?? "",
  base: pull.base?.ref ?? "",
  author: pull.user?.login ?? "",
  teams: (pull.requested_reviewers_teams ?? []).map((team) => team.id ?? 0),
});

/** Prüfungen, Stand der Reviews und ob die angemeldete Person eines schuldet; ohne `details` leer */
export const toPullSignals = (
  ref: PullRef,
  details: PullDetails | null,
  viewer: { login: string; teams: number[] } | null,
): PullSignals => ({
  checks: details?.checks ?? "",
  review: details ? reviewStatus(details.reviews) : "none",
  approvals: details ? officialApprovals(details.reviews) : 0,
  requiredApprovals: details?.requiredApprovals ?? 0,
  // Eigene Pull Requests nie, auch nicht über ein angefragtes Team (applyReviewRequestedCondition in
  // models/issues/issue_search.go); zustimmen darf die Autorin nicht
  waitingOnViewer:
    details && viewer?.login !== ref.author
      ? isWaitingOn({ reviews: details.reviews, requestedTeams: ref.teams }, viewer)
      : false,
});

/**
 * Eine Zeile der Liste aus GET …/pulls oder …/pulls/{index}; ohne `details` (geschlossen oder noch nicht geladen) bleiben
 * Prüfungen und Reviews leer. Team-Anfragen stehen in `requested_reviewers_teams`, bis ein Mitglied zustimmt oder ablehnt (SubmitReview in
 * models/issues/review.go); persönliche Anfragen kommen aus den Reviews (isWaitingOn).
 */
export function toPullSummary(
  path: { owner: string; repo: string },
  pull: S["PullRequest"],
  details: PullDetails | null,
  viewer: { login: string; teams: number[] } | null,
): PullSummary {
  return {
    ...path,
    number: pull.number ?? 0,
    title: pull.title ?? "",
    state: pull.state === "closed" ? "closed" : "open",
    author: toPerson(pull.user),
    labels: (pull.labels ?? []).map(toLabel),
    milestone: pull.milestone ? { id: pull.milestone.id ?? 0, title: pull.milestone.title ?? "" } : null,
    assignees: (pull.assignees ?? []).map(toPerson),
    comments: pull.comments ?? 0,
    isPull: true,
    merged: pull.merged ?? false,
    draft: pull.draft ?? false,
    createdAt: pull.created_at ?? "",
    updatedAt: pull.updated_at ?? "",
    closedAt: pull.closed_at ?? "",
    mergeable: pull.mergeable ?? false,
    ...toPullSignals(toPullRef(pull), details, viewer),
    additions: pull.additions ?? 0,
    deletions: pull.deletions ?? 0,
    changedFiles: pull.changed_files ?? 0,
  };
}

const REVIEW_STATES: Record<string, ReviewState> = {
  APPROVED: "approved",
  REQUEST_CHANGES: "changes_requested",
  COMMENT: "commented",
  REQUEST_REVIEW: "request_review",
  PENDING: "pending",
};

/** Ein Review; offene Entwürfe (PENDING) sieht nur, wer sie schreibt, Verzweigt zeigt sie nicht */
export function toReview(review: S["PullReview"]): Review | null {
  const state = REVIEW_STATES[review.state ?? ""];
  if (!state || state === "pending") return null;
  return {
    id: review.id ?? 0,
    author: toPerson(review.user),
    state,
    stale: review.stale ?? false,
    dismissed: review.dismissed ?? false,
    official: review.official ?? false,
    submittedAt: review.submitted_at ?? "",
  };
}

export const toReviewComment = (comment: S["PullReviewComment"]): ReviewComment => ({
  id: comment.id ?? 0,
  author: toPerson(comment.user),
  body: comment.body ?? "",
  bodyHtml: "",
  createdAt: comment.created_at ?? "",
  updatedAt: comment.updated_at ?? "",
});

/**
 * Gruppiert die Zeilenkommentare wie Forgejo (insertComment in models/issues/comment_code.go): je Review, Datei und
 * angezeigter Zeile ein Faden. Die API liefert die Zeile in `position` (neue Seite) oder `original_position` (alte
 * Seite, ToPullReviewComment in services/convert/pull_review.go), aber im per Blame gefundenen Commit; maßgeblich ist
 * deshalb die letzte Zeile des Ausschnitts (`hunkEndLine`), die Position nur, wenn der Ausschnitt fehlt.
 */
export function toThreads(comments: S["PullReviewComment"][]): ReviewThread[] {
  const threads = new Map<string, ReviewThread>();
  for (const comment of comments) {
    const side = comment.original_position ? "old" : "new";
    const line =
      hunkEndLine(comment.diff_hunk ?? "", side) ??
      (comment.original_position || comment.position || 0) + (comment.extra_lines_count ?? 0);
    const key = `${comment.pull_request_review_id}\u0000${comment.path}\u0000${side}\u0000${line}`;
    const existing = threads.get(key);
    if (existing) {
      existing.comments.push(toReviewComment(comment));
      if (comment.resolver) existing.resolvedBy = toPerson(comment.resolver);
      continue;
    }
    threads.set(key, {
      id: comment.id ?? 0,
      reviewId: comment.pull_request_review_id ?? 0,
      path: comment.path ?? "",
      side,
      line,
      diffHunk: comment.diff_hunk ?? "",
      resolvedBy: comment.resolver ? toPerson(comment.resolver) : null,
      comments: [toReviewComment(comment)],
    });
  }
  return [...threads.values()];
}

const CHECK_STATES = new Set<CheckState>(["pending", "success", "error", "failure", "warning"]);

const toCheckState = (state: string | undefined): CheckState =>
  CHECK_STATES.has(state as CheckState) ? (state as CheckState) : "pending";

/** Nur Links mit http(s); target_url setzt, wer den Status meldet */
const safeUrl = (url: string | undefined) => (url && /^https?:\/\//i.test(url) ? url : "");

/** Prüfungen am Kopf-Commit (GET …/commits/{ref}/status): je Kontext der neueste Status */
export function toChecks(status: S["CombinedStatus"] | null): { state: CheckState | ""; items: Check[] } {
  const items = (status?.statuses ?? []).map(
    (item): Check => ({
      context: item.context ?? "",
      state: toCheckState(item.status),
      description: item.description ?? "",
      url: safeUrl(item.target_url),
    }),
  );
  return { state: items.length > 0 ? toCheckState(status?.state) : "", items };
}
