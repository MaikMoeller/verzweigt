import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isDueDay } from "../../lib/due-date.ts";
import { dueToApi, MILESTONE_TITLE_MAX } from "../../lib/milestones.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { settingsCall } from "../settings-calls.ts";
import { unwrap } from "./shared.ts";

/**
 * Meilensteine eines Repos anlegen, bearbeiten, schließen und öffnen, löschen (routers/api/v1/repo/milestone.go), im
 * Namen der angemeldeten Person; Forgejo verlangt Schreibrecht auf Issues oder Pull Requests (reqRepoWriter in
 * routers/api/v1/api.go). Die Liste liest listMilestones (src/server/fns/issues.ts).
 */

const repoSchema = z.object({ owner: slugSchema, repo: slugSchema });
const idSchema = repoSchema.extend({ id: z.number().int().min(1) });

const milestoneInputSchema = z.object({
  title: z.string().trim().min(1).max(MILESTONE_TITLE_MAX),
  description: z.string().max(65_536),
  due: z.union([z.literal(""), z.string().refine(isDueDay)]),
});

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

export const createMilestone = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ milestone: milestoneInputSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const { title, description, due } = data.milestone;
    return settingsCall(() =>
      forgejo().POST("/repos/{owner}/{repo}/milestones", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: { title, description, due_on: due ? dueToApi(due) : undefined },
      }),
    );
  });

/**
 * `due` fehlt, wenn sich die Fälligkeit nicht ändert: Forgejo behält dann den Zeitpunkt, auch einen, der nicht am Ende
 * eines Tages in UTC liegt. Eine entfernte geht als Platzhalter NO_DUE_DATE hinaus, weil EditMilestone ein leeres
 * `due_on` übergeht.
 */
export const editMilestone = createServerFn({ method: "POST" })
  .validator(idSchema.extend({ milestone: milestoneInputSchema.partial({ due: true }) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const { title, description, due } = data.milestone;
    return settingsCall(() =>
      forgejo().PATCH("/repos/{owner}/{repo}/milestones/{id}", {
        params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        body: { title, description, due_on: due === undefined ? undefined : dueToApi(due) },
      }),
    );
  });

export const setMilestoneState = createServerFn({ method: "POST" })
  .validator(idSchema.extend({ state: z.enum(["open", "closed"]) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PATCH("/repos/{owner}/{repo}/milestones/{id}", {
        params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        body: { state: data.state },
      }),
    );
  });

/** Löscht den Meilenstein; seine Issues bleiben ohne Meilenstein (DeleteMilestoneByRepoID in models/issues/milestone.go) */
export const deleteMilestone = createServerFn({ method: "POST" })
  .validator(idSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/milestones/{id}", {
        params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        parseAs: "text",
      }),
    );
  });
