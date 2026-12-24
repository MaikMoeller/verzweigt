import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LABEL_DESCRIPTION_MAX, LABEL_NAME_MAX, type ManagedLabel, normalizeColor } from "../../lib/labels.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { type LabelCounts, loadLabelCounts } from "../label-counts.ts";
import { loadLabels } from "../label-list.ts";
import { labelsBase, toLabelOption } from "../labels.ts";
import { settingsCall } from "../settings-calls.ts";
import { slugSchema } from "./settings-actions.ts";
import { unwrap } from "./shared.ts";

/**
 * Labels eines Repos oder einer Organisation: Liste, anlegen, bearbeiten, löschen. Schreiben im Namen der angemeldeten
 * Person; am Repo verlangt Forgejo Schreibrecht auf Issues oder Pull Requests, an der Organisation Owner
 * (reqRepoWriter und reqOrgOwnership in routers/api/v1/api.go). Typisiert über die Pfade unter /orgs/{org}/labels,
 * deren Anfragen und Antworten am Repo dieselben sind; den Anfang des Pfads gibt labelsBase.
 */

export const labelScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("repo"), owner: slugSchema, repo: slugSchema }),
  z.object({ kind: z.literal("org"), org: slugSchema }),
]);

export const labelInputSchema = z.object({
  name: z.string().trim().min(1).max(LABEL_NAME_MAX),
  color: z
    .string()
    .refine((value) => normalizeColor(value) !== null)
    .transform((value) => normalizeColor(value) ?? value),
  description: z.string().trim().max(LABEL_DESCRIPTION_MAX),
  exclusive: z.boolean(),
  archived: z.boolean(),
});

const scopeSchema = z.object({ scope: labelScopeSchema });
const idSchema = scopeSchema.extend({ id: z.number().int().min(1) });

const listPath = (base: string) => base as "/orgs/{org}/labels";
const labelPath = (base: string) => `${base}/{id}` as "/orgs/{org}/labels/{id}";
const NO_PARAMS = { path: { org: "" } };

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

/** Alle Labels, alphabetisch (GetLabelsByRepoID, GetLabelsByOrgID), archivierte eingeschlossen */
export const listLabels = createServerFn({ method: "GET" })
  .validator(scopeSchema)
  .handler(({ data }): Promise<ManagedLabel[]> => loadLabels(data.scope).then(unwrap));

/** Offene Issues je Label eines Repos; null, wenn es zu viele zum Zählen sind */
export const getLabelCounts = createServerFn({ method: "GET" })
  .validator(z.object({ owner: slugSchema, repo: slugSchema }))
  .handler(({ data }): Promise<LabelCounts | null> => loadLabelCounts(data.owner, data.repo).then(unwrap));

export const createLabel = createServerFn({ method: "POST" })
  .validator(scopeSchema.extend({ label: labelInputSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().POST(listPath(labelsBase(data.scope)), { params: NO_PARAMS, body: toLabelOption(data.label) }),
    );
  });

export const editLabel = createServerFn({ method: "POST" })
  .validator(idSchema.extend({ label: labelInputSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PATCH(labelPath(labelsBase(data.scope)), {
        params: { path: { org: "", id: data.id } },
        body: toLabelOption(data.label),
      }),
    );
  });

/** Löscht das Label und nimmt es von allen Issues (DeleteLabel in models/issues/label.go) */
export const deleteLabel = createServerFn({ method: "POST" })
  .validator(idSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE(labelPath(labelsBase(data.scope)), {
        params: { path: { org: "", id: data.id } },
        parseAs: "text",
      }),
    );
  });
