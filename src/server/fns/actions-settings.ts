import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ActionsSettings, RegisteredRunner } from "../../lib/actions-settings.ts";
import { runnerSchema, secretSchema, variableSchema } from "../../lib/schemas/actions.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import type { Viewer } from "../../lib/types.ts";
import {
  createVariable,
  deleteRunner,
  deleteSecret,
  deleteVariable,
  loadActionsSettings,
  putSecret,
  registerRunner,
  updateVariable,
} from "../actions-settings-calls.ts";
import { currentSession } from "../auth/session.ts";
import { unwrap } from "./shared.ts";

/**
 * Secrets, Variablen und Runner von Forgejo Actions im Namen der angemeldeten Person, für ein Repo, eine Organisation
 * oder sie selbst. Forgejo prüft die Rechte: am Repo nur Owner (reqOwner(unit.TypeActions)), an der Organisation nur
 * Owner (reqOrgOwnership), unter /user die Person selbst (routers/api/v1/api.go).
 */

const scopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("repo"), owner: slugSchema, repo: slugSchema }),
  z.object({ kind: z.literal("org"), org: slugSchema }),
  z.object({ kind: z.literal("user") }),
]);

async function requireViewer(): Promise<Viewer> {
  const session = await currentSession();
  if (!session) return unwrap<never>({ ok: false, error: "not_found" });
  return session.viewer;
}

/** Ein abgelehnter Lesezugriff heißt: kein Owner, also wie im Forgejo-UI „nicht gefunden“ */
export const getActionsSettings = createServerFn({ method: "GET" })
  .validator(z.object({ scope: scopeSchema }))
  .handler(async ({ data }): Promise<ActionsSettings> => {
    await requireViewer();
    const result = await loadActionsSettings(data.scope);
    if (!result.ok && result.error === "forbidden") return unwrap<never>({ ok: false, error: "not_found" });
    return unwrap(result);
  });

export const setSecret = createServerFn({ method: "POST" })
  .validator(z.object({ scope: scopeSchema }).extend(secretSchema.shape))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return putSecret(data.scope, data.name, data.value);
  });

export const removeSecret = createServerFn({ method: "POST" })
  .validator(z.object({ scope: scopeSchema, name: secretSchema.shape.name }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteSecret(data.scope, data.name);
  });

/** Ohne `previous` eine neue Variable, sonst die bisherige unter neuem Namen oder Wert */
export const saveVariable = createServerFn({ method: "POST" })
  .validator(
    z.object({ scope: scopeSchema, previous: variableSchema.shape.name.optional() }).extend(variableSchema.shape),
  )
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return data.previous
      ? updateVariable(data.scope, data.previous, { name: data.name, value: data.value })
      : createVariable(data.scope, data.name, data.value);
  });

export const removeVariable = createServerFn({ method: "POST" })
  .validator(z.object({ scope: scopeSchema, name: variableSchema.shape.name }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteVariable(data.scope, data.name);
  });

export const addRunner = createServerFn({ method: "POST" })
  .validator(z.object({ scope: scopeSchema }).extend(runnerSchema.shape))
  .handler(async ({ data }): Promise<SettingsResult<RegisteredRunner>> => {
    await requireViewer();
    const { scope, ...input } = data;
    return registerRunner(scope, input);
  });

export const removeRunner = createServerFn({ method: "POST" })
  .validator(z.object({ scope: scopeSchema, id: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteRunner(data.scope, data.id);
  });
