import type { LoadedDiff } from "./diff-types.ts";

import type { MergeState } from "./merge-types.ts";
import type { RefKind } from "./paths.ts";

/**
 * Die Daten, die Server-Funktionen an die Seiten geben: nur die Felder, die die Oberfläche zeigt, damit die Antworten
 * klein bleiben. Gemeinsam für Server und Browser, ohne Abhängigkeit vom erzeugten Schema.
 */

export type Owner = {
  login: string;
  fullName: string;
  avatar: string;
  description: string;
  website: string;
  location: string;
  isOrg: boolean;
  id: number;
};

export type RepoSummary = {
  owner: string;
  name: string;
  description: string;
  private: boolean;
  fork: boolean;
  mirror: boolean;
  archived: boolean;
  stars: number;
  forks: number;
  language: string;
  updatedAt: string;
};

export type Repo = RepoSummary & {
  defaultBranch: string;
  website: string;
  topics: string[];
  originalUrl: string;
  cloneUrl: string;
  sshUrl: string;
  empty: boolean;
  size: number;
  releases: number;
  openIssues: number;
  openPulls: number;
  template: boolean;
  parent: string;
  hasIssues: boolean;
  hasPulls: boolean;
  /** Forgejo Actions ist für das Repo eingeschaltet */
  hasActions: boolean;
  watchers: number;
  /** Die angemeldete Person darf schreiben (Labels, Meilensteine, fremde Issues schließen) */
  canPush: boolean;
  /** Die angemeldete Person ist Admin des Repos und sieht die Einstellungen (permissions.admin) */
  canAdmin: boolean;
  /** Eine ausstehende Übertragung; `canAnswer`, wenn die angemeldete Person sie annehmen oder ablehnen darf */
  transfer: { doer: string; recipient: string; canAnswer: boolean } | null;
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  /** Forgejo hat die Suche gedrosselt; die Liste ist leer oder ungefiltert (siehe searchRepos) */
  limited?: boolean;
};

export type Entry = {
  name: string;
  path: string;
  type: "file" | "dir" | "symlink" | "submodule";
  size: number;
  lastCommitSha: string;
  lastCommitWhen: string;
};

export type CommitSummary = {
  sha: string;
  message: string;
  authorName: string;
  authorLogin: string;
  authorAvatar: string;
  date: string;
};

export type RefInfo = { ref: string; kind: RefKind; commit: string };

/** Dateipfade eines Refs für die Dateisuche; `truncated`, wenn das Repo mehr hat, als die Suche lädt */
export type FileIndex = { files: string[]; truncated: boolean };

export type Tree = { ref: RefInfo; path: string; entries: Entry[] };

export type Blob =
  | { kind: "code"; lines: string[]; size: number; language: string; lineCount: number }
  | { kind: "markdown"; html: string; lines: string[]; size: number; lineCount: number }
  | { kind: "image"; size: number }
  | { kind: "binary"; size: number }
  | { kind: "large"; size: number };

export type { DiffFile, DiffStats, LoadedDiff } from "./diff-types.ts";

export type CommitDetail = CommitSummary & {
  parents: string[];
  committerName: string;
} & LoadedDiff;

/** Ein Anhang; `url` führt über Verzweigt, bei einem externen Anhang (Link statt Datei) zu dessen Adresse */
export type ReleaseAsset = {
  id: number;
  name: string;
  size: number;
  downloads: number;
  url: string;
  external: boolean;
};

export type Release = {
  id: number;
  tag: string;
  name: string;
  html: string;
  draft: boolean;
  prerelease: boolean;
  publishedAt: string;
  author: string;
  assets: ReleaseAsset[];
  zip: string;
  tarball: string;
};

export type AppInfo = {
  forgejoUrl: string;
  theme: "neutral";
  instance: string;
  version: string;
  /** Die Anmeldung ist eingerichtet (config.ts, loginConfig) */
  loginEnabled: boolean;
};

/** Die angemeldete Person */
export type Viewer = { id: number; login: string; fullName: string; avatar: string; isAdmin: boolean };

/** Arten von Aktivität, die das Dashboard beschreibt; alle anderen zeigt es als „other“ */
export const ACTIVITY_OPS = [
  "create_repo",
  "rename_repo",
  "star_repo",
  "commit_repo",
  "push_tag",
  "delete_tag",
  "delete_branch",
  "create_issue",
  "comment_issue",
  "close_issue",
  "reopen_issue",
  "create_pull_request",
  "comment_pull",
  "merge_pull_request",
  "close_pull_request",
  "reopen_pull_request",
  "approve_pull_request",
  "reject_pull_request",
  "publish_release",
] as const;

export type ActivityOp = (typeof ACTIVITY_OPS)[number] | "other";

export type Activity = {
  id: number;
  op: ActivityOp;
  actor: { login: string; avatar: string };
  owner: string;
  repo: string;
  /** Branch oder Tag ohne refs/heads/ bzw. refs/tags/ */
  ref: string;
  /** Nummer des Issues oder Pull Requests */
  number: number;
  /** Titel des Issues, Pull Requests oder Releases, gekürzter Kommentar */
  text: string;
  commits: { sha: string; message: string }[];
  createdAt: string;
};

export type Person = { login: string; avatar: string };

export type Label = { id: number; name: string; color: string; description: string; exclusive: boolean };

export type Milestone = {
  id: number;
  title: string;
  description: string;
  state: "open" | "closed";
  openIssues: number;
  closedIssues: number;
  dueOn: string;
  closedAt: string;
};

export type IssueSummary = {
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: "open" | "closed";
  author: Person;
  labels: Label[];
  milestone: { id: number; title: string } | null;
  assignees: Person[];
  comments: number;
  isPull: boolean;
  /** Nur bei Pull Requests: gemergt und Entwurf (Titel mit WIP-Präfix) */
  merged: boolean;
  draft: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string;
};

export type Issue = IssueSummary & {
  /** Rohtext zum Bearbeiten und gerendertes, gesäubertes HTML */
  body: string;
  bodyHtml: string;
  locked: boolean;
  /** In der Liste der Issues oben angepinnt */
  pinned: boolean;
  /** Frist als Zeitpunkt, leer ohne */
  dueOn: string;
};

export type TimelineKind =
  | "comment"
  | "close"
  | "reopen"
  | "label"
  | "milestone"
  | "assignee"
  | "title"
  | "due_date"
  | "lock"
  | "pin"
  | "dependency"
  | "commit_ref"
  | "issue_ref"
  | "review"
  | "push"
  | "merge"
  | "auto_merge";

export type TimelineItem = {
  id: number;
  kind: TimelineKind;
  actor: Person;
  createdAt: string;
  updatedAt: string;
  /** Rohtext von Kommentar und Review, bei einer Sperre der Grund */
  body: string;
  bodyHtml: string;
  label: Label | null;
  /** Label, Zuständige(r), Frist, Sperre, Pin oder Abhängigkeit hinzugefügt (true) oder entfernt (false); Auto-Merge geplant (true) oder abgebrochen */
  added: boolean;
  milestone: string;
  oldMilestone: string;
  assignee: Person | null;
  oldTitle: string;
  newTitle: string;
  commitSha: string;
  ref: { owner: string; repo: string; number: number; title: string; isPull: boolean } | null;
  /** Review: seine ID; der Zustand und die Zeilenkommentare stehen in PullPage.reviews */
  reviewId: number;
  /** Push in einen Pull Request: die neuen Commits, ob mit force */
  commits: string[];
  forcePush: boolean;
};

/** `hidden`: Blocker in Repos, die die Person nicht lesen darf; Forgejo nennt nur, dass es sie gibt */
export type Dependencies = { blockedBy: IssueSummary[]; blocks: IssueSummary[]; hidden: number };

export type IssuePage = {
  issue: Issue;
  timeline: TimelineItem[];
  /** Labels und offene Meilensteine des Repos, für die Auswahl in der Seitenleiste */
  labels: Label[];
  milestones: Milestone[];
  /** Was dieses Issue blockiert und was es blockiert; null, wenn das Repo Abhängigkeiten nicht nutzt */
  dependencies: Dependencies | null;
  /** Größe, bis zu der sich Dateien anhängen lassen; null ohne Anmeldung oder wenn die Instanz keine annimmt */
  uploadLimit: number | null;
  /** Repo archiviert: nichts lässt sich ändern */
  archived: boolean;
  /** Schreibrecht am nicht archivierten Repo: Labels, Meilenstein, Schließen fremder Issues */
  canTriage: boolean;
  /** Adminrecht am nicht archivierten Repo: anpinnen (reqAdmin in routers/api/v1/api.go) */
  canPin: boolean;
  /** Angemeldet, Repo nicht archiviert und Issue nicht gesperrt (oder mit Schreibrecht) */
  canComment: boolean;
};

export type ReviewState = "approved" | "changes_requested" | "commented" | "request_review" | "pending";

export type ReviewComment = {
  id: number;
  author: Person;
  body: string;
  bodyHtml: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * Zeilenkommentare eines Reviews an einer Stelle, gruppiert wie in Forgejo nach Review, Datei und Zeile
 * (models/issues/comment_code.go). `line` ist die letzte Zeile des Bereichs auf der Seite `side`.
 */
export type ReviewThread = {
  id: number;
  reviewId: number;
  path: string;
  side: "old" | "new";
  line: number;
  /** Ausschnitt des Diffs bis zur kommentierten Zeile, wie Forgejo ihn speichert */
  diffHunk: string;
  resolvedBy: Person | null;
  comments: ReviewComment[];
};

export type Review = {
  id: number;
  author: Person;
  state: ReviewState;
  stale: boolean;
  dismissed: boolean;
  /** Zählt für den Branch-Schutz: Schreibrecht oder Freigabeliste (IsOfficialReviewer in models/issues/review.go) */
  official: boolean;
  submittedAt: string;
};

export type CheckState = "pending" | "success" | "error" | "failure" | "warning";

export type Check = { context: string; state: CheckState; description: string; url: string };

export const MERGE_STYLES = ["merge", "rebase", "rebase-merge", "squash", "fast-forward-only"] as const;

export type MergeStyle = (typeof MERGE_STYLES)[number];

/** Head oder Base eines Pull Requests; `exists` ist false, wenn Branch oder Fork gelöscht sind */
export type Branch = { owner: string; repo: string; ref: string; sha: string; exists: boolean };

export type Pull = Issue & {
  head: Branch;
  base: Branch;
  mergedAt: string;
  mergedBy: Person | null;
  /** Ohne Konflikt und fertig geprüft; Forgejo sagt nicht, welche Dateien kollidieren */
  mergeable: boolean;
  mergeCommitSha: string;
  additions: number;
  deletions: number;
  changedFiles: number;
};

/** Stand der Reviews in einer Zeile der Liste: angeforderte Änderungen gehen vor Zustimmung */
export type ReviewStatus = "approved" | "changes_requested" | "none";

/**
 * Eine Zeile der Liste der Pull Requests. Prüfungen, Reviews und „wartet auf mich“ gibt es nur für offene; bei
 * geschlossenen sind sie leer.
 */
export type PullSummary = IssueSummary & {
  mergeable: boolean;
  checks: CheckState | "";
  review: ReviewStatus;
  /** Offizielle Zustimmungen, wie der Branch-Schutz sie zählt (GetGrantedApprovalsCount in models/issues/pull.go) */
  approvals: number;
  /** Pflicht-Zustimmungen des Ziel-Branches (`required_approvals` aus GET …/branches/{branch}), 0 ohne Schutz */
  requiredApprovals: number;
  waitingOnViewer: boolean;
  additions: number;
  deletions: number;
  changedFiles: number;
};

export type PullList = Page<PullSummary> & { counts: { open: number; closed: number } };

/** Die Inbox über alle Repos (/pulls), mit den Organisationen der Person für die Auswahl des Besitzers */
export type Inbox = Page<PullSummary> & { orgs: string[] };

/** Die Unterhaltung eines Pull Requests; was das Merge-Panel braucht, steht in MergeState */
export type PullPage = Omit<IssuePage, "issue"> &
  MergeState & {
    issue: Pull;
    reviews: Review[];
    threads: ReviewThread[];
    checks: { state: CheckState | ""; items: Check[] };
  };

export type PullFiles = LoadedDiff & { headSha: string };
