import type { UploadTarget } from "~/lib/attachments.ts";
import type { IssuePage, Viewer } from "~/lib/types.ts";

/**
 * Was die angemeldete Person an einem Issue oder Pull Request darf, wie Forgejo es prüft: Titel, Text und Zustand
 * ändert im gesperrten Issue nur, wer Schreibrecht hat (routers/api/v1/permissions/req_edit_issue.go), im
 * archivierten Repo niemand.
 */
export function issuePermissions(page: Pick<IssuePage, "issue" | "archived" | "canTriage">, viewer: Viewer | null) {
  const isAuthor = viewer !== null && viewer.login === page.issue.author.login;
  const canEditIssue = page.canTriage || (isAuthor && !page.issue.locked && !page.archived);
  return { isAuthor, canEditIssue };
}

/** Wohin der Editor Dateien hochlädt; Forgejo erlaubt es, wem das Issue gehört oder wer Schreibrecht hat */
export function uploadTarget(
  page: Pick<IssuePage, "issue" | "archived" | "canTriage" | "uploadLimit">,
  viewer: Viewer | null,
): UploadTarget | undefined {
  if (page.uploadLimit === null || !issuePermissions(page, viewer).canEditIssue) return undefined;
  return { number: page.issue.number, maxBytes: page.uploadLimit };
}

/** Wie Forgejo: Kommentare bearbeitet, wer sie geschrieben hat oder Schreibrecht hat, auch im gesperrten Issue */
export function commentEditor(page: Pick<IssuePage, "archived" | "canTriage">, viewer: Viewer | null) {
  return (login: string) => viewer !== null && !page.archived && (viewer.login === login || page.canTriage);
}

/**
 * Ob die Seite Review-Anfragen anbietet: am offenen, nicht gemergten Pull Request im nicht archivierten Repo, mit
 * Schreibrecht oder als Autorin. Forgejo erlaubt es auch Mitarbeitenden mit Leserecht (CanDoerChangeReviewRequests in
 * services/issue/assignee.go), das kennt die Seite nicht; an geschlossenen lehnt es ab (ErrReviewRequestOnClosedPR).
 */
export function canRequestReviews(
  page: Pick<IssuePage, "archived" | "canTriage"> & {
    issue: { author: { login: string }; state: string; merged: boolean };
  },
  viewer: Viewer | null,
): boolean {
  if (viewer === null || page.archived || page.issue.state !== "open" || page.issue.merged) return false;
  return page.canTriage || viewer.login === page.issue.author.login;
}
