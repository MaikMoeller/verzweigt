import { readCapped } from "../lib/patch.ts";
import { type ReverseFailure, reversePatch, withBinaries } from "../lib/reverse-patch.ts";
import { bodyLines, MAX_DIFF_BYTES } from "./diff.ts";
import { unwrap } from "./fns/shared.ts";
import { call, fetchRaw, forgejo } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { type CommitRef, mergedCommits } from "./merged-commits.ts";

/** Die umgekehrten Patches zu einem gemergten Pull Request */

/** So viele Commits nimmt Verzweigt höchstens einzeln zurück (Rebase, Fast-forward) */
const MAX_COMMITS = 20;

type Failure = { ok: false; reason: ReverseFailure | "too_large" };

const toCommitRef = (commit: components["schemas"]["Commit"]): CommitRef => ({
  sha: commit.sha ?? "",
  parents: (commit.parents ?? []).map((parent) => parent.sha ?? ""),
  date: commit.commit?.author?.date ?? "",
  committed: commit.commit?.committer?.date ?? "",
  message: commit.commit?.message ?? "",
});

/** Ein Diff als Text; null über MAX_DIFF_BYTES */
const loadText = async (path: string) => readCapped(bodyLines(unwrap(await fetchRaw(path))), MAX_DIFF_BYTES);

type RepoPath = { owner: string; repo: string };

/** Die Commits, die der Merge auf den Ziel-Branch gebracht hat, neueste zuerst */
async function loadMerged(path: RepoPath, number: number, sha: string, base: string): Promise<string[] | null> {
  const query = { limit: MAX_COMMITS + 1, files: false, verification: false };
  const [history, own] = await Promise.all([
    call(() =>
      forgejo().GET("/repos/{owner}/{repo}/commits", { params: { path, query: { ...query, sha, stat: false } } }),
    ),
    call(() =>
      forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/commits", {
        params: { path: { ...path, index: number }, query },
      }),
    ),
  ]);
  const merged = mergedCommits(unwrap(history).map(toCommitRef), unwrap(own).map(toCommitRef));
  if (!merged || merged.length < 2 || merged.length > MAX_COMMITS) return merged;
  // Bauten zwei Pull Requests aufeinander auf, stehen die Commits des früheren in beiden; ab dessen Merge gehören sie ihm
  const pulls = await Promise.all(
    merged
      .slice(1)
      .map((commit) =>
        call(() =>
          forgejo().GET("/repos/{owner}/{repo}/commits/{sha}/pull", { params: { path: { ...path, sha: commit } } }),
        ),
      ),
  );
  // Nur „keiner“ zählt als Nein; bei jedem anderen Fehler nähme das Zurücknehmen sonst still zu viel mit
  const earlier = pulls.findIndex((result) => {
    if (!result.ok && result.error === "not_found") return false;
    const pull = unwrap(result);
    return pull.merged && pull.base?.ref === base;
  });
  return earlier < 0 ? merged : merged.slice(0, earlier + 1);
}

/**
 * Je gemergtem Commit ein umgekehrter Patch, neueste zuerst. Maßstab ist, was der Merge am Ziel geändert hat, wie bei
 * `git revert`: Der Diff des Pull Requests zählt auch mit, was dort schon war, etwa aus einem zuvor gemergten, auf dem
 * dieser aufbaut. Aus ihm kommt nur der Inhalt der Binärdateien, der im Diff eines Commits fehlt.
 */
export async function loadReversed(
  path: RepoPath,
  number: number,
  sha: string,
  target: string,
): Promise<{ ok: true; patches: string[] } | Failure> {
  const base = `/repos/${encodeURIComponent(path.owner)}/${encodeURIComponent(path.repo)}`;
  const commits = await loadMerged(path, number, sha, target);
  if (!commits) return { ok: false, reason: "unsupported" };
  if (commits.length > MAX_COMMITS) return { ok: false, reason: "too_large" };
  const [whole, ...diffs] = await Promise.all([
    loadText(`${base}/pulls/${number}.diff?binary=true`),
    ...commits.map((commit) => loadText(`${base}/git/commits/${commit}.diff`)),
  ]);
  const patches: string[] = [];
  for (const diff of diffs) {
    if (diff === null || whole === null || whole === undefined) return { ok: false, reason: "too_large" };
    // Text, der kein UTF-8 ist, käme verändert zurück: Die API nimmt den Patch nur als JSON
    if (diff.includes("\uFFFD")) return { ok: false, reason: "unsupported" };
    const reversed = reversePatch(withBinaries(diff, whole));
    if (reversed.ok) patches.push(reversed.patch);
    else if (reversed.reason !== "empty") return reversed;
  }
  return patches.length > 0 ? { ok: true, patches } : { ok: false, reason: "empty" };
}
