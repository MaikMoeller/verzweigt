import { PULL_FILTERS } from "./pull-filters.ts";
import { oneOf, pageNumber, searchParams, text } from "./search-params.ts";

/** Forgejo trennt den Filter nach Labels an Kommas; nach einem Label mit Komma lässt sich deshalb nicht filtern */
export const canFilterByLabel = (name: string) => !name.includes(",");

/** Sortierung der Listen, Werte von Forgejo (`sort` in GET /repos/{owner}/{repo}/issues); leer ist die neueste zuerst */
export const ISSUE_SORTS = [
  "",
  "oldest",
  "recentupdate",
  "leastupdate",
  "mostcomment",
  "leastcomment",
  "nearduedate",
] as const;

export type IssueSort = (typeof ISSUE_SORTS)[number];

/** Länger ist kein Login in Forgejo; längere Namen in der URL zählen als kein Filter */
export const LOGIN_MAX = 100;

const labelText = (value: unknown) => {
  const name = text()(value);
  return canFilterByLabel(name) ? name : "";
};

/** Suchparameter der Listen von Issues und Pull Requests eines Repos, in der URL */
const issueFields = {
  state: oneOf(["open", "closed"], "open"),
  q: text(),
  label: labelText,
  milestone: text(),
  author: text(LOGIN_MAX),
  assignee: text(LOGIN_MAX),
  sort: oneOf(ISSUE_SORTS, ""),
  page: pageNumber,
};

export const issueSearchSchema = searchParams(issueFields);

export type IssueSearch = ReturnType<typeof issueSearchSchema>;

export const ISSUE_SEARCH_DEFAULTS = {
  state: "open" as const,
  q: "",
  label: "",
  milestone: "",
  author: "",
  assignee: "",
  sort: "" as const,
  page: 1,
};

/** Dazu für Pull Requests der Schnellfilter, der im Browser auf die geladene Seite wirkt (src/lib/pull-filters.ts) */
export const pullSearchSchema = searchParams({
  ...issueFields,
  filter: oneOf(["", ...PULL_FILTERS], ""),
});

export type PullSearch = ReturnType<typeof pullSearchSchema>;

export const PULL_SEARCH_DEFAULTS = { ...ISSUE_SEARCH_DEFAULTS, filter: "" as const };

/** Die Suchparameter als Filter für listIssues */
export const toIssueFilters = (search: IssueSearch, type: "issues" | "pulls") => ({
  type,
  state: search.state,
  q: search.q,
  labels: search.label ? [search.label] : [],
  milestone: search.milestone,
  author: search.author,
  assignee: search.assignee,
  sort: search.sort,
  page: search.page,
});

/** Nummer eines Issues oder Pull Requests aus der URL; sonst null (404) */
export const toIssueNumber = (value: string) => (/^[1-9]\d{0,9}$/.test(value) ? Number(value) : null);
