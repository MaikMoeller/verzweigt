import { deferHeavy, diffStats, parseDiff, parseFile } from "../lib/diff.ts";
import { type GeneratedRule, isGenerated, parseGitattributes } from "../lib/generated.ts";
import { pickFilePatch, readCapped } from "../lib/patch.ts";
import type { FileColors, PatchColors } from "../lib/patch-colors.ts";
import type { DiffFile, LoadedDiff } from "../lib/types.ts";
import { readRaw } from "./blob.ts";
import { colorFiles, colorPatch } from "./diff-colors.ts";
import { patchDigest } from "./diff-digest.ts";
import { unwrap, unwrapPage } from "./fns/shared.ts";
import { call, fetchRaw, forgejo } from "./forgejo/client.ts";
import { toListedCommitFile, toListedPullFile } from "./forgejo/map.ts";

/**
 * Diffs von Commits und Pull Requests. Bis MAX_DIFF_BYTES liest der Server den ganzen `.diff` und zerlegt ihn; schwere
 * Dateien (erzeugt oder über LARGE_FILE_LINES Zeilen) gehen ohne Patch an den Browser, der ihn beim Aufklappen je
 * Datei holt (loadFilePatch). Darüber kommt nur die Liste der Dateien aus der API, jeder Patch einzeln.
 */

/** Größe des Diffs, bis zu der der Server ihn ganz liest; ebenso die Grenze für den Patch einer Datei */
export const MAX_DIFF_BYTES = 8 * 1024 * 1024;

/** Seitengröße der Listen in Forgejo ([api] MAX_RESPONSE_ITEMS, modules/setting/api.go) */
const LIST_PAGE = 50;

/** So viele Dateien zeigt die Liste eines Diffs über MAX_DIFF_BYTES höchstens (20 Seiten der API) */
const MAX_LISTED_FILES = 1000;

export type DiffSource = { owner: string; repo: string } & ({ pull: number } | { sha: string });

function diffPath(source: DiffSource): string {
  const repo = `/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repo)}`;
  return "pull" in source ? `${repo}/pulls/${source.pull}.diff` : `${repo}/git/commits/${source.sha}.diff`;
}

/** Die Zeilen einer Antwort, während sie ankommt; bricht der Leser ab, endet auch der Download */
export async function* bodyLines(response: Response): AsyncGenerator<string> {
  if (!response.body) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const parts = (rest + value).split("\n");
      rest = parts.pop() ?? "";
      yield* parts;
    }
    if (rest) yield rest;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** `linguist-generated` aus der `.gitattributes` im Wurzelverzeichnis am Stand `ref`; ohne Datei keine Regeln */
async function loadGeneratedRules(source: DiffSource, ref: string): Promise<GeneratedRule[]> {
  if (!ref) return [];
  const raw = await readRaw(source.owner, source.repo, ref, ".gitattributes");
  return raw.ok ? parseGitattributes(new TextDecoder().decode(raw.data)) : [];
}

/** Über MAX_DIFF_BYTES: die Dateien eines Pull Requests aus der API, mit Zeilen (GetPullRequestFiles) */
async function listPullFiles(source: DiffSource & { pull: number }): Promise<Omit<LoadedDiff, "stats">> {
  const page = async (number: number) =>
    call(() =>
      forgejo().GET("/repos/{owner}/{repo}/pulls/{index}/files", {
        params: {
          path: { owner: source.owner, repo: source.repo, index: source.pull },
          query: { page: number, limit: LIST_PAGE },
        },
      }),
    );
  const first = unwrapPage(await page(1));
  const pages = Math.min(Math.ceil(first.total / LIST_PAGE), MAX_LISTED_FILES / LIST_PAGE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, async (_, i) => unwrap(await page(i + 2))),
  );
  const files = [first.data, ...rest].flat().map(toListedPullFile);
  return { files, truncated: true, omitted: Math.max(0, first.total - files.length) };
}

/** Über MAX_DIFF_BYTES: die Dateien eines Commits aus der API, ohne Zeilen je Datei, sortiert wie im Diff */
async function listCommitFiles(source: DiffSource & { sha: string }): Promise<LoadedDiff> {
  const commit = unwrap(
    await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/git/commits/{sha}", {
        params: {
          path: { owner: source.owner, repo: source.repo, sha: source.sha },
          query: { stat: true, files: true, verification: false },
        },
      }),
    ),
  );
  // Forgejo baut die Liste aus einer Map (ToCommit in services/convert/git_commit.go), die Reihenfolge ist zufällig
  const all = (commit.files ?? []).map(toListedCommitFile).sort((a, b) => (a.newName < b.newName ? -1 : 1));
  const files = all.slice(0, MAX_LISTED_FILES);
  return {
    files,
    stats: { additions: commit.stats?.additions ?? 0, deletions: commit.stats?.deletions ?? 0, files: all.length },
    truncated: true,
    omitted: all.length - files.length,
  };
}

/** Erzeugt oder nicht, und der Abdruck, solange der Patch noch dabei ist (deferHeavy nimmt ihn heraus) */
const annotateFiles = (files: DiffFile[], rules: GeneratedRule[], ref: string) =>
  files.map((file) => ({ ...file, generated: isGenerated(file.newName, rules), digest: patchDigest(file, ref) }));

/**
 * Lädt einen Diff von Forgejo und zerlegt ihn in Dateien; `ref` ist der Stand, dessen `.gitattributes` gilt (Kopf des
 * Pull Requests oder der Commit, wie GetDiffFull in services/gitdiff/gitdiff.go).
 */
export async function loadDiff(source: DiffSource, ref: string): Promise<LoadedDiff> {
  const [response, rules] = await Promise.all([fetchRaw(diffPath(source)), loadGeneratedRules(source, ref)]);
  const text = await readCapped(bodyLines(unwrap(response)), MAX_DIFF_BYTES);
  if (text === null) {
    const listed = "pull" in source ? await listPullFiles(source) : await listCommitFiles(source);
    const files = annotateFiles(listed.files, rules, ref);
    return { stats: diffStats(files), ...listed, files };
  }
  const files = annotateFiles(parseDiff(text), rules, ref);
  return { files: deferHeavy(files), stats: diffStats(files), truncated: false, omitted: 0 };
}

/** Der Patch einer Datei, aus dem Diff gelesen, bis sie vorbei ist; null, wenn sie fehlt oder zu groß ist */
export async function loadFilePatch(
  source: DiffSource,
  newName: string,
): Promise<{ patch: string; binary: boolean; colors: PatchColors | null } | null> {
  const response = unwrap(await fetchRaw(diffPath(source)));
  const patch = await pickFilePatch(bodyLines(response), newName, MAX_DIFF_BYTES);
  if (patch === null) return null;
  const { binary } = parseFile(patch.split("\n", 50));
  return { patch, binary, colors: binary ? null : await colorPatch(patch, newName) };
}

/**
 * Syntaxfarben der Dateien, deren Patch schon mit dem Diff kam. Die Seite fragt danach, wenn der Diff schon
 * steht; über MAX_DIFF_BYTES gibt es keine, dort bringt jede nachgeladene Datei ihre mit.
 */
export async function loadDiffColors(source: DiffSource, ref: string): Promise<FileColors[]> {
  const [response, rules] = await Promise.all([fetchRaw(diffPath(source)), loadGeneratedRules(source, ref)]);
  const text = await readCapped(bodyLines(unwrap(response)), MAX_DIFF_BYTES);
  return text === null ? [] : colorFiles(deferHeavy(annotateFiles(parseDiff(text), rules, ref)));
}
