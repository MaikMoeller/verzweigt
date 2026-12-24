import { stripRefKind } from "../lib/forgejo-links.ts";
import { hasDotSegment, looksLikeSha, refCandidates } from "../lib/paths.ts";
import type { RefInfo } from "../lib/types.ts";
import { call, forgejo } from "./forgejo/client.ts";
import type { Result } from "./forgejo/errors.ts";

/**
 * Löst den Splat einer URL in Ref und Pfad auf (src/lib/paths.ts, refCandidates): für jede Aufteilung, kürzester Ref
 * zuerst, fragt Forgejo nach Branch, Tag und zuletzt Commit. Die erste, die es gibt, gilt.
 */

export const repoPath = (owner: string, repo: string) => ({ owner, repo });

async function branch(owner: string, repo: string, name: string): Promise<Result<RefInfo>> {
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/branches/{branch}", {
      params: { path: { ...repoPath(owner, repo), branch: name } },
    }),
  );
  return result.ok ? { ok: true, data: { ref: name, kind: "branch", commit: result.data.commit?.id ?? "" } } : result;
}

async function tag(owner: string, repo: string, name: string): Promise<Result<RefInfo>> {
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/tags/{tag}", { params: { path: { ...repoPath(owner, repo), tag: name } } }),
  );
  return result.ok ? { ok: true, data: { ref: name, kind: "tag", commit: result.data.commit?.sha ?? "" } } : result;
}

async function commit(owner: string, repo: string, sha: string): Promise<Result<RefInfo>> {
  const result = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/git/commits/{sha}", {
      params: { path: { ...repoPath(owner, repo), sha }, query: { stat: false, files: false, verification: false } },
    }),
  );
  return result.ok ? { ok: true, data: { ref: sha, kind: "commit", commit: result.data.sha ?? sha } } : result;
}

/** Sucht einen Ref; „unavailable“ bricht ab, „nicht gefunden“ probiert die nächste Art */
export async function findRef(owner: string, repo: string, name: string): Promise<Result<RefInfo>> {
  const lookups: ((o: string, r: string, n: string) => Promise<Result<RefInfo>>)[] = [branch, tag];
  if (looksLikeSha(name)) lookups.push(commit);
  for (const lookup of lookups) {
    const result = await lookup(owner, repo, name);
    if (result.ok || result.error !== "not_found") return result;
  }
  return { ok: false, error: "not_found" };
}

type ResolvedSplat = Result<RefInfo & { path: string }>;

async function firstRef(owner: string, repo: string, splat: string): Promise<ResolvedSplat> {
  for (const candidate of refCandidates(splat)) {
    const result = await findRef(owner, repo, candidate.ref);
    if (result.ok) return { ok: true, data: { ...result.data, path: candidate.path } };
    if (result.error !== "not_found") return result;
  }
  return { ok: false, error: "not_found" };
}

/**
 * Adressen aus Forgejo nennen die Art des Refs davor (/commits/branch/main). Sie fällt erst weg, wenn es keinen Ref
 * dieses Namens gibt, und nur einmal: Jede Runde fragt Forgejo nach allen Aufteilungen.
 */
export async function resolveSplat(owner: string, repo: string, splat: string): Promise<ResolvedSplat> {
  // Git kennt keine Refs und Pfade mit „..“; fetch löste sie in der Adresse der API auf
  if (hasDotSegment(splat)) return { ok: false, error: "not_found" };
  const result = await firstRef(owner, repo, splat);
  const stripped = stripRefKind(splat);
  if (result.ok || result.error !== "not_found" || stripped === splat) return result;
  return firstRef(owner, repo, stripped);
}
