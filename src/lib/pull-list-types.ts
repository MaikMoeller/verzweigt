import type { CheckState, IssueSummary, Page } from "./types.ts";

/** Typen der Listen von Pull Requests: im Repo und in der Inbox */

/** Stand der Reviews in einer Zeile der Liste: angeforderte Änderungen gehen vor Zustimmung */
export type ReviewStatus = "approved" | "changes_requested" | "none";

/** Was je offenem Pull Request eigene Abfragen braucht: Prüfungen, Reviews und Pflicht-Zustimmungen */
export type PullSignals = {
  checks: CheckState | "";
  review: ReviewStatus;
  /** Offizielle Zustimmungen, wie der Branch-Schutz sie zählt (GetGrantedApprovalsCount in models/issues/pull.go) */
  approvals: number;
  /** Pflicht-Zustimmungen des Ziel-Branches (`required_approvals` aus GET …/branches/{branch}), 0 ohne Schutz */
  requiredApprovals: number;
  waitingOnViewer: boolean;
};

/**
 * Eine Zeile der Liste der Pull Requests. Prüfungen, Reviews und „wartet auf mich“ gibt es nur für offene; bei
 * geschlossenen sind sie leer.
 */
export type PullSummary = IssueSummary &
  PullSignals & {
    mergeable: boolean;
    additions: number;
    deletions: number;
    changedFiles: number;
  };

/** Womit die Seite die Angaben (PullSignals) eines offenen Pull Requests nachlädt */
export type PullRef = { number: number; sha: string; base: string; author: string; teams: number[] };

/** Die Zeilen kommen ohne Prüfungen und Reviews; `open` nennt die Pull Requests, zu denen es welche gibt */
export type PullList = Page<PullSummary> & { counts: { open: number; closed: number }; open: PullRef[] };

/** Die Inbox über alle Repos (/pulls), mit den Organisationen der Person für die Auswahl des Besitzers */
export type Inbox = Page<PullSummary> & { orgs: string[] };
