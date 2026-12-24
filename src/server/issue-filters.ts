import { canFilterByLabel } from "../lib/issue-search.ts";
import type { ManagedLabel } from "../lib/labels.ts";
import { call, forgejo } from "./forgejo/client.ts";
import { loadRepoAndOrgLabels } from "./label-list.ts";

/** Was es in den Listen eines Repos zu filtern gibt */

export type FilterMilestone = { title: string; state: "open" | "closed" };
export type FilterLabel = Pick<ManagedLabel, "id" | "name" | "color" | "description"> & {
  /** Warum Forgejo danach nicht filtern kann */
  blocked: "comma" | "twice" | null;
};
export type IssueFilterOptions = {
  labels: FilterLabel[];
  milestones: FilterMilestone[];
};

/** Höchstens so viele gibt Forgejo je Seite heraus; ältere Meilensteine stehen auf ihrer eigenen Seite */
const PAGE = 50;

async function loadMilestones(
  owner: string,
  repo: string,
  state: "open" | "closed",
): Promise<(FilterMilestone & { id: number })[]> {
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/milestones", {
      params: { path: { owner, repo }, query: { state, page: 1, limit: PAGE } },
    }),
  );
  return result.ok ? result.data.map(({ id, title }) => ({ id: id ?? 0, title: title ?? "", state })) : [];
}

/**
 * Forgejo sucht Labels nur nach Namen (routers/api/v1/repo/issue.go): Es trennt sie an Kommas, und heißen welche an Repo
 * und Organisation gleich, findet es nur Issues mit beiden.
 */
const blockedBy = (name: string, names: string[]): FilterLabel["blocked"] => {
  if (!canFilterByLabel(name)) return "comma";
  return names.indexOf(name) === names.lastIndexOf(name) ? null : "twice";
};

const isFirst = (name: string, index: number, names: string[]) => names.indexOf(name) === index;

/** Labels von Repo und Organisation, auch archivierte (alte Issues tragen sie), Meilensteine mit den offenen zuerst */
export async function loadIssueFilters(owner: string, repo: string): Promise<IssueFilterOptions> {
  const [labels, open, closed] = await Promise.all([
    loadRepoAndOrgLabels(owner, repo),
    loadMilestones(owner, repo, "open"),
    loadMilestones(owner, repo, "closed"),
  ]);
  const names = labels.map((label) => label.name);
  const milestones = [...open, ...closed];
  /** Von gleichnamigen nimmt Forgejo den zuerst angelegten; ein Eintrag für den anderen zeigte dessen Issues */
  const isFound = ({ id, title }: { id: number; title: string }) =>
    !milestones.some((other) => other.title === title && other.id < id);
  return {
    labels: labels
      .filter((label, index) => isFirst(label.name, index, names))
      .map(({ id, name, color, description }) => ({ id, name, color, description, blocked: blockedBy(name, names) })),
    milestones: milestones.filter(isFound).map(({ title, state }) => ({ title, state })),
  };
}
