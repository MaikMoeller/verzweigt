import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { CreatedOAuthApp, KeysPage, OAuthApp } from "../../lib/account.ts";
import { gpgKeySchema, gpgVerifySchema, oauthAppSchema } from "../../lib/schemas/account-keys.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import {
  addGpgKey,
  createOAuthApp,
  deleteGpgKey,
  deleteOAuthApp,
  deleteSshKey,
  loadKeys,
  loadOAuthApps,
  verifyGpgKey,
} from "../account-calls.ts";
import { currentSession } from "../auth/session.ts";
import { unwrap } from "./shared.ts";

/**
 * SSH- und GPG-Schlüssel und OAuth2-Anwendungen der angemeldeten Person (/user/keys, /user/gpg_keys,
 * /user/applications/oauth2 in routers/api/v1/api.go)
 */

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "not_found" });
}

const idSchema = z.object({ id: z.number().int().min(1) });

export const getKeys = createServerFn({ method: "GET" }).handler(async (): Promise<KeysPage> => {
  await requireSession();
  return unwrap(await loadKeys());
});

export const removeSshKey = createServerFn({ method: "POST" })
  .validator(idSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return deleteSshKey(data.id);
  });

export const saveGpgKey = createServerFn({ method: "POST" })
  .validator(gpgKeySchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return addGpgKey(data);
  });

export const confirmGpgKey = createServerFn({ method: "POST" })
  .validator(gpgVerifySchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return verifyGpgKey(data);
  });

export const removeGpgKey = createServerFn({ method: "POST" })
  .validator(idSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return deleteGpgKey(data.id);
  });

export const getOAuthApps = createServerFn({ method: "GET" }).handler(async (): Promise<OAuthApp[]> => {
  await requireSession();
  return unwrap(await loadOAuthApps());
});

/** Das Secret geht nur in dieser Antwort an den Browser; es landet in keinem Log und keiner Abfrage */
export const addOAuthApp = createServerFn({ method: "POST" })
  .validator(oauthAppSchema)
  .handler(async ({ data }): Promise<SettingsResult<CreatedOAuthApp>> => {
    await requireSession();
    return createOAuthApp(data);
  });

export const removeOAuthApp = createServerFn({ method: "POST" })
  .validator(idSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return deleteOAuthApp(data.id);
  });
