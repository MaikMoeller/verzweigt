import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { repoOptionsSchema, repoSchema, slugSchema } from "../../lib/schemas/settings.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { toEditRepoOption } from "../settings.ts";
import { settingsCall } from "../settings-calls.ts";
import { unwrap } from "./shared.ts";

/**
 * Ändert die Einstellungen eines Repos im Namen der angemeldeten Person: PATCH /repos/{owner}/{repo} (Allgemeines,
 * Bereiche, Pull Requests, Archiv, Name) und die Übertragung. Forgejo prüft die Rechte (reqAdmin, reqOwner in
 * routers/api/v1/api.go); Ablehnungen kommen als Grund zurück (settingsFailure).
 */

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

export const editRepo = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ options: repoOptionsSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PATCH("/repos/{owner}/{repo}", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: toEditRepoOption(data.options),
      }),
    );
  });

/** Archivieren und wieder freigeben; ein Mirror lässt sich nicht archivieren (updateRepoArchivedState) */
export const setArchived = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ archived: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PATCH("/repos/{owner}/{repo}", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: { archived: data.archived },
      }),
    );
  });

/** Umbenennen; Forgejo leitet die alte Adresse danach weiter (LookupRepoRedirect), Verzweigt geht zur neuen */
export const renameRepo = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ name: slugSchema }))
  .handler(async ({ data }): Promise<SettingsResult<{ name: string }>> => {
    await requireSession();
    return settingsCall(
      () =>
        forgejo().PATCH("/repos/{owner}/{repo}", {
          params: { path: { owner: data.owner, repo: data.repo } },
          body: { name: data.name },
        }),
      (_response, body) => ({ name: (body as { name?: string } | undefined)?.name ?? data.name }),
    );
  });

/**
 * Überträgt das Repo; zur Bestätigung muss der Name des Repos eingegeben sein. Forgejo überträgt sofort (202), wenn
 * die Person Administrator ist, an sich selbst überträgt oder in der Ziel-Organisation Repos anlegen darf; sonst
 * wartet die Übertragung auf die Zustimmung des Ziels (201, StartRepositoryTransfer in services/repository/transfer.go).
 */
export const transferRepo = createServerFn({ method: "POST" })
  .validator(
    repoSchema
      .extend({ newOwner: slugSchema, confirm: z.string().max(100) })
      .refine((value) => value.confirm === value.repo, { path: ["confirm"] }),
  )
  .handler(async ({ data }): Promise<SettingsResult<{ done: boolean; owner: string }>> => {
    await requireSession();
    return settingsCall(
      () =>
        forgejo().POST("/repos/{owner}/{repo}/transfer", {
          params: { path: { owner: data.owner, repo: data.repo } },
          body: { new_owner: data.newOwner },
        }),
      (response) => ({ done: response.status === 202, owner: data.newOwner }),
    );
  });

/**
 * Eine ausstehende Übertragung annehmen oder ablehnen; das darf nur das Ziel (CanUserAcceptTransfer in
 * models/repo_transfer.go), und nur, wenn es das Repo sehen kann (RepoAccess vor acceptOrRejectRepoTransfer)
 */
export const answerTransfer = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ accept: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const path = { owner: data.owner, repo: data.repo };
    return settingsCall(() =>
      data.accept
        ? forgejo().POST("/repos/{owner}/{repo}/transfer/accept", { params: { path } })
        : forgejo().POST("/repos/{owner}/{repo}/transfer/reject", { params: { path } }),
    );
  });
