import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { accountKey } from "~/lib/account.ts";
import { isDone, type RunStatus } from "~/lib/action-types.ts";
import { type ActionsScope, actionsScopeKey } from "~/lib/actions-settings.ts";
import type { InboxGroup } from "~/lib/inbox.ts";
import { type LabelScope, labelScopeKey } from "~/lib/labels.ts";
import { orgKey } from "~/lib/org.ts";
import { pullRefresh, type Unmergeable } from "~/lib/pull-refresh.ts";
import { type HookScope, hookScopeKey } from "~/lib/webhooks.ts";
import { getBlocked, getEmails, getProfile } from "~/server/fns/account.ts";
import { getKeys, getOAuthApps } from "~/server/fns/account-keys.ts";
import { getJobLog, getRunPage, listDispatchWorkflows, listRuns } from "~/server/fns/actions.ts";
import { getActionsSettings } from "~/server/fns/actions-settings.ts";
import { getAppInfo, getViewer } from "~/server/fns/app.ts";
import { listBranches } from "~/server/fns/branches.ts";
import { getCommit, getCommits, getLatestCommits } from "~/server/fns/commits.ts";
import { getCompare } from "~/server/fns/compare.ts";
import { getDashboard } from "~/server/fns/dashboard.ts";
import { getFilePatch } from "~/server/fns/diff.ts";
import { getBlob, getFileIndex, getReadme, getRootEntries, getTree } from "~/server/fns/files.ts";
import { listInbox } from "~/server/fns/inbox.ts";
import { listAssignees } from "~/server/fns/issue-actions.ts";
import { listPinnedIssues } from "~/server/fns/issue-state.ts";
import { getIssuePage, listIssues, listMilestones, listMyIssues } from "~/server/fns/issues.ts";
import { getLabelCounts, listLabels } from "~/server/fns/labels.ts";
import { listPushMirrors } from "~/server/fns/mirrors.ts";
import { countUnread, listNotifications } from "~/server/fns/notifications.ts";
import { getOrgMembers, getOrgProfile, getOrgRole, getOrgTeam, getOrgTeams } from "~/server/fns/org.ts";
import { getPullCommits, getPullFiles, getPullPage, listPulls } from "~/server/fns/pulls.ts";
import { getReactions } from "~/server/fns/reactions.ts";
import { listRefs } from "~/server/fns/refs.ts";
import { getRelease, getReleases } from "~/server/fns/releases.ts";
import { getRepoSocial } from "~/server/fns/repo-social.ts";
import { getOwner, getRepo, type RepoSearch, searchRepos } from "~/server/fns/repos.ts";
import { listReviewerCandidates } from "~/server/fns/review-requests.ts";
import {
  getCollaboration,
  getRepoSettings,
  listBranchRules,
  listDeployKeys,
  listTagRules,
  searchUsers,
} from "~/server/fns/settings.ts";
import { listWebhooks } from "~/server/fns/webhooks.ts";

/**
 * Abfragen für TanStack Query, eine je Datenart. Loader rufen ensureQueryData (SSR und Vorladen beim Hover), Seiten
 * useSuspenseQuery mit denselben Optionen. Die Schlüssel beginnen mit der Art, dann Owner und Repo.
 */

type RepoKey = { owner: string; repo: string };
type SplatKey = RepoKey & { splat: string };

export const appInfoQuery = () =>
  queryOptions({ queryKey: ["app"], queryFn: () => getAppInfo(), staleTime: Number.POSITIVE_INFINITY });

export const viewerQuery = () =>
  queryOptions({ queryKey: ["viewer"], queryFn: () => getViewer(), staleTime: Number.POSITIVE_INFINITY });

export const repoSearchQuery = (search: RepoSearch) =>
  queryOptions({ queryKey: ["repos", search], queryFn: () => searchRepos({ data: search }) });

export const ownerQuery = (owner: string) =>
  queryOptions({ queryKey: ["owner", owner], queryFn: () => getOwner({ data: { owner } }) });

export const repoQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({ queryKey: ["repo", owner, repo], queryFn: () => getRepo({ data: { owner, repo } }) });

export const rootEntriesQuery = ({ owner, repo, ref }: RepoKey & { ref: string }) =>
  queryOptions({
    queryKey: ["root", owner, repo, ref],
    queryFn: () => getRootEntries({ data: { owner, repo, ref } }),
  });

export const readmeQuery = ({ owner, repo, ref, name }: RepoKey & { ref: string; name: string }) =>
  queryOptions({
    queryKey: ["readme", owner, repo, ref, name],
    queryFn: () => getReadme({ data: { owner, repo, ref, name } }),
  });

export const latestCommitsQuery = ({ owner, repo, ref }: RepoKey & { ref: string }) =>
  queryOptions({
    queryKey: ["latest-commits", owner, repo, ref],
    queryFn: () => getLatestCommits({ data: { owner, repo, ref } }),
  });

export const treeQuery = ({ owner, repo, splat }: SplatKey) =>
  queryOptions({ queryKey: ["tree", owner, repo, splat], queryFn: () => getTree({ data: { owner, repo, splat } }) });

export const blobQuery = ({ owner, repo, splat }: SplatKey) =>
  queryOptions({ queryKey: ["blob", owner, repo, splat], queryFn: () => getBlob({ data: { owner, repo, splat } }) });

export const fileIndexQuery = ({ owner, repo, ref }: RepoKey & { ref: string }) =>
  queryOptions({
    queryKey: ["file-index", owner, repo, ref],
    queryFn: () => getFileIndex({ data: { owner, repo, ref } }),
  });

export const refsQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({ queryKey: ["refs", owner, repo], queryFn: () => listRefs({ data: { owner, repo } }) });

export const branchesQuery = ({ owner, repo, page }: RepoKey & { page: number }) =>
  queryOptions({
    queryKey: ["branches", owner, repo, page],
    queryFn: () => listBranches({ data: { owner, repo, page } }),
  });

/** Wen die angemeldete Person als Reviewer anfragen kann; erst geladen, wenn die Auswahl aufgeht */
export const reviewerCandidatesQuery = ({ owner, repo, author }: RepoKey & { author: string }) =>
  queryOptions({
    queryKey: ["reviewer-candidates", owner, repo, author],
    queryFn: () => listReviewerCandidates({ data: { owner, repo, author } }),
  });

/** Wem sich ein Issue zuweisen lässt; erst geladen, wenn die Auswahl aufgeht */
export const assigneesQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({ queryKey: ["assignees", owner, repo], queryFn: () => listAssignees({ data: { owner, repo } }) });

export const commitsQuery = ({ owner, repo, splat, page }: SplatKey & { page: number }) =>
  queryOptions({
    queryKey: ["commits", owner, repo, splat, page],
    queryFn: () => getCommits({ data: { owner, repo, splat, page } }),
  });

/** Commits und Dateien zwischen zwei Refs; null, wenn einer fehlt */
export const compareQuery = ({ owner, repo, base, head }: RepoKey & { base: string; head: string }) =>
  queryOptions({
    queryKey: ["compare", owner, repo, base, head],
    queryFn: () => getCompare({ data: { owner, repo, base, head } }),
  });

export const commitQuery = ({ owner, repo, sha }: RepoKey & { sha: string }) =>
  queryOptions({
    queryKey: ["commit", owner, repo, sha],
    queryFn: () => getCommit({ data: { owner, repo, sha } }),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const releasesQuery = ({ owner, repo, page }: RepoKey & { page: number }) =>
  queryOptions({
    queryKey: ["releases", owner, repo, page],
    queryFn: () => getReleases({ data: { owner, repo, page } }),
  });

export const releaseQuery = ({ owner, repo, id }: RepoKey & { id: number }) =>
  queryOptions({
    queryKey: ["release", owner, repo, id],
    queryFn: () => getRelease({ data: { owner, repo, id } }),
  });

export const dashboardQuery = ({ page }: { page: number }) =>
  queryOptions({ queryKey: ["dashboard", page], queryFn: () => getDashboard({ data: { page } }) });

type IssueFilters = {
  type?: "issues" | "pulls";
  state: "open" | "closed";
  q: string;
  labels: string[];
  milestone: string;
  page: number;
};

export const issuesQuery = ({ owner, repo, ...filters }: RepoKey & IssueFilters) =>
  queryOptions({
    queryKey: ["issues", owner, repo, filters],
    queryFn: () => listIssues({ data: { owner, repo, ...filters } }),
  });

/** Angepinnte Issues, über der ungefilterten Liste */
export const pinnedIssuesQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["issues", owner, repo, "pinned"],
    queryFn: () => listPinnedIssues({ data: { owner, repo } }),
  });

/** Pull Requests mit Prüfungen und Reviews; die Schnellfilter wirken im Browser auf die Seite und fehlen im Schlüssel */
export const pullListQuery = ({ owner, repo, ...filters }: RepoKey & Omit<IssueFilters, "type">) =>
  queryOptions({
    queryKey: ["pull-list", owner, repo, filters],
    queryFn: () => listPulls({ data: { owner, repo, ...filters } }),
  });

export const issueQuery = ({ owner, repo, number }: RepoKey & { number: number }) =>
  queryOptions({
    queryKey: ["issue", owner, repo, number],
    queryFn: () => getIssuePage({ data: { owner, repo, number } }),
  });

/**
 * Reaktionen eines Issues oder Pull Requests und der genannten Kommentare; die Seite lädt sie nach, damit Text und
 * Timeline nicht auf die Anfragen je Kommentar warten. Ein neuer Kommentar ändert den Schlüssel.
 */
export const reactionsQuery = ({ owner, repo, number, comments }: RepoKey & { number: number; comments: number[] }) =>
  queryOptions({
    queryKey: ["reactions", owner, repo, number, comments],
    queryFn: () => getReactions({ data: { owner, repo, number, comments } }),
  });

/** Abstand des Nachladens eines Pull Requests, der sich gerade von selbst ändert */
export const PULL_REFRESH_MS = 5_000;

/** Seit wann ein Pull Request nicht mergeable ist, je Query; begrenzt das Nachladen bei einem echten Konflikt */
const unmergeableSince = new WeakMap<object, Unmergeable>();

/**
 * Solange Prüfungen laufen, ein Auto-Merge wartet oder Forgejo auf Konflikte prüft, lädt die Seite nach (pullRefresh);
 * TanStack Query fragt das nach jeder Änderung der Query ab.
 */
export const pullQuery = ({ owner, repo, number }: RepoKey & { number: number }) =>
  queryOptions({
    queryKey: ["pull", owner, repo, number],
    queryFn: () => getPullPage({ data: { owner, repo, number } }),
    refetchInterval: (query) => {
      if (!query.state.data) return false;
      const { settling, unmergeable } = pullRefresh(query.state.data, unmergeableSince.get(query) ?? null, Date.now());
      if (unmergeable) unmergeableSince.set(query, unmergeable);
      else unmergeableSince.delete(query);
      return settling ? PULL_REFRESH_MS : false;
    },
  });

export const pullFilesQuery = ({ owner, repo, number }: RepoKey & { number: number }) =>
  queryOptions({
    queryKey: ["pull-files", owner, repo, number],
    queryFn: () => getPullFiles({ data: { owner, repo, number } }),
  });

/** Wessen Diff: ein Pull Request mit seinem Kopf oder ein Commit; der Stand gehört in den Schlüssel */
export type DiffOrigin = RepoKey & { sha: string; pull?: number };

/** Patch einer nachgeladenen Datei; ändert sich nicht, solange der Stand gleich bleibt */
export const filePatchQuery = ({ owner, repo, sha, pull }: DiffOrigin, path: string) =>
  queryOptions({
    queryKey: ["file-patch", owner, repo, sha, pull ?? 0, path],
    queryFn: () => getFilePatch({ data: pull ? { owner, repo, pull, path } : { owner, repo, sha, path } }),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const pullCommitsQuery = ({ owner, repo, number, page }: RepoKey & { number: number; page: number }) =>
  queryOptions({
    queryKey: ["pull-commits", owner, repo, number, page],
    queryFn: () => getPullCommits({ data: { owner, repo, number, page } }),
  });

export const milestonesQuery = ({ owner, repo, state, page }: RepoKey & { state: "open" | "closed"; page: number }) =>
  queryOptions({
    queryKey: ["milestones", owner, repo, state, page],
    queryFn: () => listMilestones({ data: { owner, repo, state, page } }),
  });

/** Labels eines Repos oder einer Organisation zum Verwalten, alle auf einmal */
export const labelsQuery = (scope: LabelScope) =>
  queryOptions({ queryKey: labelScopeKey(scope), queryFn: () => listLabels({ data: { scope } }) });

/** Offene Issues je Label; unter „issues“, damit sie nach jeder Änderung an einem Issue neu lädt */
export const labelCountsQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["issues", owner, repo, "label-counts"],
    queryFn: () => getLabelCounts({ data: { owner, repo } }),
  });

type MyIssueFilters = {
  filter: "created" | "assigned" | "mentioned";
  state: "open" | "closed";
  q: string;
  page: number;
};

export const myIssuesQuery = (filters: MyIssueFilters) =>
  queryOptions({ queryKey: ["my-issues", filters], queryFn: () => listMyIssues({ data: filters }) });

export const inboxQuery = (filters: { group: InboxGroup; owner: string; page: number }) =>
  queryOptions({ queryKey: ["inbox", filters], queryFn: () => listInbox({ data: filters }) });

export const notificationsQuery = (filters: { all: boolean; page: number }) =>
  queryOptions({ queryKey: ["notifications", filters], queryFn: () => listNotifications({ data: filters }) });

/** Zahl in der Seitenleiste; nach einer Minute neu, damit sie ohne Push-Kanal halbwegs aktuell bleibt */
export const unreadQuery = () =>
  queryOptions({ queryKey: ["notifications", "unread"], queryFn: () => countUnread(), refetchInterval: 60_000 });

export const repoSocialQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({ queryKey: ["repo-social", owner, repo], queryFn: () => getRepoSocial({ data: { owner, repo } }) });

/** Solange etwas läuft, lädt die Seite alle so viele Millisekunden nach (kein Push-Kanal in der API) */
export const ACTIONS_REFRESH_MS = 5_000;

type RunFilters = { status?: RunStatus; workflow?: string; page: number };

export const actionRunsQuery = ({ owner, repo, ...filters }: RepoKey & RunFilters) =>
  queryOptions({
    queryKey: ["action-runs", owner, repo, filters],
    queryFn: () => listRuns({ data: { owner, repo, ...filters } }),
    refetchInterval: (query) =>
      query.state.data?.items.some((run) => !isDone(run.status)) ? ACTIONS_REFRESH_MS : false,
  });

export const actionRunQuery = ({ owner, repo, number }: RepoKey & { number: number }) =>
  queryOptions({
    queryKey: ["action-run", owner, repo, number],
    queryFn: () => getRunPage({ data: { owner, repo, number } }),
    refetchInterval: (query) => (query.state.data && !isDone(query.state.data.run.status) ? ACTIONS_REFRESH_MS : false),
  });

/** Workflows, die man von Hand starten kann; ändern sich nur mit einem Push auf den Standard-Branch */
export const dispatchWorkflowsQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["dispatch-workflows", owner, repo],
    queryFn: () => listDispatchWorkflows({ data: { owner, repo } }),
    staleTime: 60_000,
  });

/**
 * Das Log eines Jobs; `live`, solange der Job läuft. `live` steht im Schlüssel und das Log veraltet sofort: Ist der Job
 * fertig, lädt die Seite das Log einmal neu, auch nach einem Neustart, und zeigt bis dahin das alte. Direkt nach dem Ende antwortet Forgejo kurz mit 500, solange es das Log
 * ablegt (OpenJobLogReader in GetActionJobLogs, routers/api/v1/repo/action.go); dafür zwei neue Versuche.
 */
export const jobLogQuery = ({ owner, repo, jobId, live }: RepoKey & { jobId: number; live: boolean }) =>
  queryOptions({
    queryKey: ["job-log", owner, repo, jobId, live],
    queryFn: () => getJobLog({ data: { owner, repo, jobId } }),
    refetchInterval: live ? ACTIONS_REFRESH_MS : false,
    staleTime: 0,
    placeholderData: keepPreviousData,
    retry: 2,
    retryDelay: 1_000,
  });

/** Einstellungen eines Repos, nur für Admins; die Schlüssel beginnen mit „settings“, damit ein Speichern alle trifft */
export const repoSettingsQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["settings", owner, repo, "general"],
    queryFn: () => getRepoSettings({ data: { owner, repo } }),
  });

export const collaborationQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["settings", owner, repo, "collaboration"],
    queryFn: () => getCollaboration({ data: { owner, repo } }),
  });

export const deployKeysQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["settings", owner, repo, "keys"],
    queryFn: () => listDeployKeys({ data: { owner, repo } }),
  });

export const branchRulesQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["settings", owner, repo, "branches"],
    queryFn: () => listBranchRules({ data: { owner, repo } }),
  });

export const tagRulesQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({ queryKey: ["settings", owner, repo, "tags"], queryFn: () => listTagRules({ data: { owner, repo } }) });

/** Webhooks eines Repos oder einer Organisation */
export const webhooksQuery = (scope: HookScope) =>
  queryOptions({ queryKey: hookScopeKey(scope), queryFn: () => listWebhooks({ data: { scope } }) });

export const pushMirrorsQuery = ({ owner, repo }: RepoKey) =>
  queryOptions({
    queryKey: ["settings", owner, repo, "push-mirrors"],
    queryFn: () => listPushMirrors({ data: { owner, repo } }),
  });

/** Secrets, Variablen und Runner eines Repos, einer Organisation oder der angemeldeten Person */
export const actionsSettingsQuery = (scope: ActionsScope) =>
  queryOptions({ queryKey: actionsScopeKey(scope), queryFn: () => getActionsSettings({ data: { scope } }) });

/** Konto der angemeldeten Person (/user/settings/…): Profil, Schlüssel, E-Mails, OAuth2-Anwendungen, Blockierte */
export const profileQuery = () => queryOptions({ queryKey: accountKey("profile"), queryFn: () => getProfile() });
export const keysQuery = () => queryOptions({ queryKey: accountKey("keys"), queryFn: () => getKeys() });
export const emailsQuery = () => queryOptions({ queryKey: accountKey("emails"), queryFn: () => getEmails() });
export const oauthAppsQuery = () =>
  queryOptions({ queryKey: accountKey("applications"), queryFn: () => getOAuthApps() });
export const blockedQuery = () => queryOptions({ queryKey: accountKey("blocked"), queryFn: () => getBlocked() });

/** Rolle der angemeldeten Person in der Organisation: Owner, Mitglied oder keine (Einstellungen der Organisation) */
export const orgRoleQuery = (org: string) =>
  queryOptions({ queryKey: ["org-settings", org, "access"], queryFn: () => getOrgRole({ data: { org } }) });

export const orgProfileQuery = (org: string) =>
  queryOptions({ queryKey: orgKey(org, "profile"), queryFn: () => getOrgProfile({ data: { org } }) });

export const orgMembersQuery = (org: string) =>
  queryOptions({ queryKey: orgKey(org, "members"), queryFn: () => getOrgMembers({ data: { org } }) });

export const orgTeamsQuery = (org: string) =>
  queryOptions({ queryKey: orgKey(org, "teams"), queryFn: () => getOrgTeams({ data: { org } }) });

/** Unter dem Schlüssel der Teams, damit eine Änderung am Team auch die Liste neu lädt */
export const orgTeamQuery = (org: string, team: string) =>
  queryOptions({
    queryKey: [...orgKey(org, "teams"), team.toLowerCase()],
    queryFn: () => getOrgTeam({ data: { org, team } }),
  });

export const userSearchQuery = (q: string) =>
  queryOptions({ queryKey: ["user-search", q], queryFn: () => searchUsers({ data: { q } }), enabled: q.trim() !== "" });
