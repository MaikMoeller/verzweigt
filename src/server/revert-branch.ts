import { call, callNoContent, forgejo } from "./forgejo/client.ts";
import { type RevertFailure, revertFailure } from "./revert.ts";

type RepoPath = { owner: string; repo: string };

/** Ein Patch als Commit (`POST …/diffpatch`, routers/api/v1/repo/patch.go); null, wenn es geklappt hat */
async function applyPatch(
  path: RepoPath,
  body: { branch: string; new_branch?: string; content: string; message: string },
): Promise<RevertFailure | null> {
  try {
    // `sha` verlangt die API, benutzt es hier aber nicht
    const { response, error } = await forgejo().POST("/repos/{owner}/{repo}/diffpatch", {
      params: { path },
      body: { ...body, sha: "-" },
    });
    return response.ok ? null : revertFailure(response.status, JSON.stringify(error ?? ""));
  } catch (error) {
    console.error("Revert failed:", error instanceof Error ? error.name : error);
    return "unknown";
  }
}

async function dropBranch(path: RepoPath, branch: string): Promise<boolean> {
  const dropped = await callNoContent(() =>
    forgejo().DELETE("/repos/{owner}/{repo}/branches/{branch}", { params: { path: { ...path, branch } } }),
  );
  return dropped.ok;
}

/** Ob der Branch gegenüber dem Ziel nichts ändert; bei einem Fehler nein, dann entsteht der Pull Request trotzdem */
async function isUnchanged(path: RepoPath, base: string, branch: string): Promise<boolean> {
  const compared = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/compare/{basehead}", {
      params: { path: { ...path, basehead: `${base}...${branch}` } },
    }),
  );
  return compared.ok && compared.data.files?.length === 0;
}

/**
 * Legt den Branch mit einem Commit je Patch an. Alle in einem Patch gingen schief: Ändert ein Commit eine Datei, die ein
 * früherer angelegt hat, bliebe sie stehen (gemessen an 17.0.5). Scheitert ein späterer oder ändern alle zusammen nichts,
 * verschwindet der Branch wieder; „partial“, wenn eine Schutzregel das verhindert.
 */
export async function applyPatches(
  path: RepoPath,
  { base, branch, patches, message }: { base: string; branch: string; patches: string[]; message: string },
): Promise<RevertFailure | null> {
  for (const [index, content] of patches.entries()) {
    const target = index === 0 ? { branch: base, new_branch: branch } : { branch };
    const count = patches.length > 1 ? ` ${index + 1}/${patches.length}` : "";
    const failure = await applyPatch(path, { ...target, content, message: `${message}${count}` });
    if (!failure) continue;
    return index === 0 || (await dropBranch(path, branch)) ? failure : "partial";
  }
  // Schon von Hand aufgehoben: Forgejo legt dann einen leeren Commit an
  if (!(await isUnchanged(path, base, branch))) return null;
  return (await dropBranch(path, branch)) ? "empty" : "partial";
}

/** Der Pull Request aus einem früheren Zurücknehmen mit diesem Branch */
export async function findRevertPull(
  path: RepoPath,
  base: string,
  head: string,
): Promise<{ number: number; open: boolean } | null> {
  const found = await call(() =>
    forgejo().GET("/repos/{owner}/{repo}/pulls/{base}/{head}", { params: { path: { ...path, base, head } } }),
  );
  return found.ok ? { number: found.data.number ?? 0, open: found.data.state === "open" } : null;
}
