import { createServerFn } from "@tanstack/react-start";
import type { NewRepoOptions, NewRepoResult } from "../../lib/new-repo.ts";
import { newRepoSchema } from "../../lib/schemas/new-repo.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { loadCanImport, loadRepoOwners, loadRepoTemplates, newRepoFailure, toCreateRepoOption } from "../new-repo.ts";
import { unwrap } from "./shared.ts";

/**
 * Neues Repo im Namen der angemeldeten Person: `POST /user/repos` für sie selbst, `POST /orgs/{org}/repos` für eine
 * Organisation (routers/api/v1/repo/repo.go). Rechte und Namen prüft Forgejo.
 */

export const getNewRepoOptions = createServerFn({ method: "GET" }).handler(async (): Promise<NewRepoOptions> => {
  const session = await currentSession();
  if (!session) return unwrap({ ok: false, error: "forbidden" });
  const [owners, templates, canImport] = await Promise.all([
    loadRepoOwners(session.viewer),
    loadRepoTemplates(),
    loadCanImport(),
  ]);
  return { owners, ...templates, canImport };
});

export const createRepo = createServerFn({ method: "POST" })
  .validator(newRepoSchema)
  .handler(async ({ data }): Promise<NewRepoResult> => {
    const session = await currentSession();
    if (!session) return unwrap({ ok: false, error: "forbidden" });
    const body = toCreateRepoOption(data);
    const own = data.owner.toLowerCase() === session.viewer.login.toLowerCase();
    const answer = await (own
      ? forgejo().POST("/user/repos", { body })
      : forgejo().POST("/orgs/{org}/repos", { params: { path: { org: data.owner } }, body })
    ).catch((error: unknown) => {
      console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
      return null;
    });
    if (!answer) return unwrap({ ok: false, error: "unavailable" });
    const { response, data: repo, error } = answer;
    if (repo) return { ok: true, owner: repo.owner?.login ?? data.owner, repo: repo.name ?? data.name };
    if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
    return { ok: false, reason: newRepoFailure(response.status, JSON.stringify(error ?? "")) };
  });
