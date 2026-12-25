import type { PullSignals, PullSummary, ReviewStatus } from "./pull-list-types.ts";
import { latestReviews } from "./reviews.ts";
import type { Review } from "./types.ts";

/**
 * Schnellfilter der Liste der Pull Requests: was sich mergen lässt, was hängt und wo die angemeldete Person ein
 * Review schuldet. Die API filtert nicht nach Prüfungen, Konflikten oder Reviews (ListPullRequests in
 * routers/api/v1/repo/pull.go kennt nur state, sort, labels, milestone, poster, base und head); die Filter wirken
 * deshalb auf die geladene Seite.
 */

export const PULL_FILTERS = ["ready", "broken", "waiting"] as const;

export type PullFilter = (typeof PULL_FILTERS)[number];

/**
 * Was die Entscheidung braucht. `mergeable` kommt aus Forgejo und ist false bei Konflikt, Fehler, laufender
 * Konfliktprüfung und Entwurf (Mergeable in models/issues/pull.go).
 */
export type PullFlags = Pick<
  PullSummary,
  "state" | "draft" | "mergeable" | "checks" | "review" | "approvals" | "requiredApprovals" | "waitingOnViewer"
>;

/**
 * Zahl der offiziellen Zustimmungen: je Person ihr maßgebliches Review, wenn es zustimmt und offiziell ist. Forgejo
 * nimmt `official` bei jedem neuen Review und jeder neuen Anfrage von den früheren Reviews der Person zurück
 * (SubmitReview, AddReviewRequest in models/issues/review.go) und zählt die übrigen (GetGrantedApprovalsCount in
 * models/issues/pull.go).
 */
export const officialApprovals = (reviews: Review[]) =>
  latestReviews(reviews).filter((review) => review.state === "approved" && review.official).length;

/**
 * Stand der Reviews: Änderungen angefordert, sobald das maßgebliche Review einer Person es tut; zugestimmt mit
 * mindestens einer offiziellen Zustimmung. Offiziell heißt in Forgejo Schreibrecht oder Freigabeliste des
 * Branch-Schutzes (IsOfficialReviewer in models/issues/review.go); nur solche zählt der Branch-Schutz
 * (HasEnoughApprovals in models/issues/pull.go). Verworfene Reviews zählen nicht (latestReviews).
 */
export function reviewStatus(reviews: Review[]): ReviewStatus {
  const latest = latestReviews(reviews);
  if (latest.some((review) => review.state === "changes_requested")) return "changes_requested";
  return officialApprovals(reviews) > 0 ? "approved" : "none";
}

/** Konflikt: Forgejo meldet ihn nur als `mergeable: false`, das bei Entwürfen immer gilt (Mergeable in models/issues/pull.go) */
export const hasConflict = (pull: Pick<PullFlags, "state" | "draft" | "mergeable">) =>
  pull.state === "open" && !pull.draft && !pull.mergeable;

/**
 * Bereit: offen, kein Entwurf, kein Konflikt, Prüfungen grün oder keine, keine angeforderten Änderungen und so viele
 * offizielle Zustimmungen, wie der Branch-Schutz des Ziel-Branches verlangt, ohne Schutz also keine (HasEnoughApprovals
 * in models/issues/pull.go). Die Zahl liest jede Person mit Leserecht aus GET …/branches/{branch} (`required_approvals`,
 * ToBranch in services/convert/convert.go); `/branch_protections` stünde nur Admins offen.
 */
export function isReady(pull: PullFlags): boolean {
  return (
    pull.state === "open" &&
    !pull.draft &&
    pull.mergeable &&
    (pull.checks === "" || pull.checks === "success") &&
    pull.review !== "changes_requested" &&
    pull.approvals >= pull.requiredApprovals
  );
}

/** Kaputt: offen und Prüfungen rot (failure, error) oder Konflikt */
export function isBroken(pull: PullFlags): boolean {
  return pull.state === "open" && (pull.checks === "failure" || pull.checks === "error" || hasConflict(pull));
}

/**
 * Ob ein Review der angemeldeten Person aussteht, persönlich oder über ein Team. `requested_reviewers` am Pull Request
 * taugt dafür nicht: Forgejo füllt es mit allen, deren letztes Review zustimmt, ablehnt oder anfragt
 * (LoadRequestedReviewers in models/issues/pull.go, GetReviewsByIssueID in models/issues/review_list.go). Maßgeblich
 * ist deshalb, ob das letzte entscheidende Review der Person eine Anfrage ist; Team-Anfragen nimmt Forgejo zurück,
 * sobald ein Mitglied zustimmt oder ablehnt (SubmitReview in models/issues/review.go).
 */
export function isWaitingOn(
  pull: { reviews: Review[]; requestedTeams: number[] },
  viewer: { login: string; teams: number[] } | null,
): boolean {
  if (!viewer) return false;
  const own = latestReviews(pull.reviews).find((review) => review.author.login === viewer.login);
  return own?.state === "request_review" || pull.requestedTeams.some((team) => viewer.teams.includes(team));
}

/** Die Zeilen mit nachgeladenen Prüfungen und Reviews, je Nummer; was fehlt, bleibt, wie es ist */
export const withSignals = (pulls: PullSummary[], signals: Record<number, PullSignals> | undefined): PullSummary[] =>
  signals ? pulls.map((pull) => ({ ...pull, ...signals[pull.number] })) : pulls;

export function matchesPullFilter(pull: PullFlags, filter: PullFilter | ""): boolean {
  switch (filter) {
    case "ready":
      return isReady(pull);
    case "broken":
      return isBroken(pull);
    case "waiting":
      return pull.state === "open" && pull.waitingOnViewer;
    default:
      return true;
  }
}
