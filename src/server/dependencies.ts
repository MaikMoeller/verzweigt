import type { Dependencies } from "../lib/types.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { toIssueSummary } from "./issues.ts";

/** Mehr nennt Verzweigt nicht; auch Forgejo liefert höchstens so viele je Seite */
const LIMIT = 50;

type ApiIssues = Result<components["schemas"]["Issue"][]>;

/** Ein Issue ohne Leserecht liefert Forgejo mit Nummer 0 und ohne Repo (gemessen gegen 17.0.5) */
const isReadable = (issue: components["schemas"]["Issue"]) => Boolean(issue.number && issue.repository);

/** Beide Listen; sind Abhängigkeiten im Repo aus, antwortet Forgejo mit 404 und es gibt keine */
export const toDependencies = (blockedBy: ApiIssues, blocks: ApiIssues): Dependencies | null =>
  blockedBy.ok && blocks.ok
    ? {
        blockedBy: blockedBy.data.filter(isReadable).map(toIssueSummary),
        blocks: blocks.data.filter(isReadable).map(toIssueSummary),
        hidden: [...blockedBy.data, ...blocks.data].filter((issue) => !isReadable(issue)).length,
      }
    : null;

/** Was ein Issue oder einen Pull Request blockiert (`dependencies`) und was er selbst blockiert (`blocks`) */
export async function loadDependencies(owner: string, repo: string, index: number): Promise<Dependencies | null> {
  const params = { path: { owner, repo, index: index }, query: { limit: LIMIT } };
  const [blockedBy, blocks] = await Promise.all([
    call(() => forgejo().GET("/repos/{owner}/{repo}/issues/{index}/dependencies", { params })),
    call(() => forgejo().GET("/repos/{owner}/{repo}/issues/{index}/blocks", { params })),
  ]);
  return toDependencies(blockedBy, blocks);
}
