import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import type { components } from "./forgejo/schema.gen.ts";

type ApiIssue = components["schemas"]["Issue"];

/** Offene Issues je Label-ID */
export type LabelCounts = Record<number, number>;

const PAGE = 50;
/** Bis so viele offene Issues zählt Verzweigt; darüber wären es zu viele Aufrufe für eine Zahl am Rand */
export const COUNT_LIMIT = 500;

/** Zählt je Label die Issues, die es tragen; ein Label ohne Issue fehlt */
export const countByLabel = (issues: Pick<ApiIssue, "labels">[]): LabelCounts =>
  issues
    .flatMap((issue) => issue.labels ?? [])
    .reduce<LabelCounts>((counts, { id = 0 }) => Object.assign(counts, { [id]: (counts[id] ?? 0) + 1 }), {});

const loadPage = (owner: string, repo: string, page: number): Promise<Result<ApiIssue[]>> =>
  call(() =>
    forgejo().GET("/repos/{owner}/{repo}/issues", {
      params: { path: { owner, repo }, query: { type: "issues", state: "open", page, limit: PAGE } },
    }),
  );

/**
 * Zahl der offenen Issues je Label eines Repos. Am Label nennt die API keine; Verzweigt liest deshalb die offenen
 * Issues, das sind meist weniger Aufrufe als einer je Label. Null bei mehr als COUNT_LIMIT.
 */
export async function loadLabelCounts(owner: string, repo: string): Promise<Result<LabelCounts | null>> {
  const first = await loadPage(owner, repo, 1);
  if (!first.ok) return first;
  const total = first.total ?? 0;
  if (total > COUNT_LIMIT) return { ok: true, data: null };
  // Eine Instanz kann weniger je Seite liefern als verlangt (MAX_RESPONSE_ITEMS)
  const size = first.data.length || PAGE;
  const pages = Array.from({ length: Math.max(0, Math.ceil(total / size) - 1) }, (_, index) => index + 2);
  const rest = await Promise.all(pages.map((page) => loadPage(owner, repo, page)));
  const failed = rest.find((result) => !result.ok);
  if (failed && !failed.ok) return failed;
  return { ok: true, data: countByLabel([first, ...rest].flatMap((result) => (result.ok ? result.data : []))) };
}
