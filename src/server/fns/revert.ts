import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentSession } from "../auth/session.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { type RevertResult, revertBranch, revertTitle } from "../revert.ts";
import { applyPatches, findRevertPull } from "../revert-branch.ts";
import { loadReversed } from "../revert-patches.ts";
import { unwrap } from "./shared.ts";

/**
 * Nimmt einen gemergten Pull Request zurück: ein neuer Branch am Ziel mit den umgekehrten Commits, daraus ein neuer
 * Pull Request. Am Ziel selbst ändert sich nichts.
 */

const name = z.string().min(1).max(100);

/** So oft weicht der Name aus, wenn ein früheres Zurücknehmen seinen Branch behalten hat */
const MAX_ATTEMPTS = 5;

export const revertPull = createServerFn({ method: "POST" })
  .validator(z.object({ owner: name, repo: name, number: z.number().int().min(1) }))
  .handler(async ({ data: { owner, repo, number } }): Promise<RevertResult> => {
    if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
    const path = { owner, repo };
    const pull = unwrap(
      await call(() =>
        forgejo().GET("/repos/{owner}/{repo}/pulls/{index}", { params: { path: { ...path, index: number } } }),
      ),
    );
    const sha = pull.merge_commit_sha ?? "";
    if (!pull.merged || !sha) return { ok: false, reason: "not_merged" };
    const base = pull.base?.ref ?? "";
    const reversed = await loadReversed(path, number, sha, base);
    if (!reversed.ok) return { ...reversed, sha };

    const title = revertTitle(pull.title ?? "");
    for (const attempt of Array.from({ length: MAX_ATTEMPTS }, (_, index) => index + 1)) {
      const branch = revertBranch(number, attempt);
      const failure = await applyPatches(path, {
        base,
        branch,
        patches: reversed.patches,
        message: `${title} (#${number})`,
      });
      if (failure === "exists") {
        const earlier = await findRevertPull(path, base, branch);
        if (!earlier) return { ok: false, reason: "exists", branch };
        if (earlier.open) return { ok: false, reason: "open", number: earlier.number };
        continue;
      }
      if (failure === "partial") return { ok: false, reason: "partial", branch };
      if (failure) return { ok: false, reason: failure, sha };
      const created = await call(() =>
        forgejo().POST("/repos/{owner}/{repo}/pulls", {
          params: { path },
          body: { base, head: branch, title, body: `Reverts #${number}` },
        }),
      );
      return created.ok ? { ok: true, number: created.data.number ?? 0 } : { ok: false, reason: "pull_failed", branch };
    }
    return { ok: false, reason: "exists", branch: revertBranch(number, MAX_ATTEMPTS) };
  });
