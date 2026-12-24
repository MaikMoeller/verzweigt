import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AccountEmail, BlockedUser, Profile } from "../../lib/account.ts";
import { avatarSchema, emailSchema, profileSchema } from "../../lib/schemas/account.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import {
  addEmail,
  deleteAvatar,
  deleteEmail,
  loadBlocked,
  loadEmails,
  loadProfile,
  refreshViewer,
  setBlocked,
  updateProfile,
  uploadAvatar,
} from "../account-calls.ts";
import { currentSession } from "../auth/session.ts";
import { unwrap } from "./shared.ts";

/**
 * Profil, Avatar, E-Mail-Adressen und blockierte Personen der angemeldeten Person (/user in routers/api/v1/api.go).
 * Ohne Sitzung gibt es die Seiten nicht; die Routen leiten vorher zur Anmeldung.
 */

async function requireSession() {
  const session = await currentSession();
  if (!session) return unwrap<never>({ ok: false, error: "not_found" });
  return session;
}

export const getProfile = createServerFn({ method: "GET" }).handler(async (): Promise<Profile> => {
  await requireSession();
  return unwrap(await loadProfile());
});

export const saveProfile = createServerFn({ method: "POST" })
  .validator(z.object({ changed: profileSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const result = await updateProfile(data.changed);
    if (result.ok && data.changed.fullName !== undefined) await refreshViewer();
    return result;
  });

export const setAvatar = createServerFn({ method: "POST" })
  .validator(avatarSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const result = await uploadAvatar(data.image);
    if (result.ok) await refreshViewer();
    return result;
  });

export const removeAvatar = createServerFn({ method: "POST" }).handler(async (): Promise<SettingsResult> => {
  await requireSession();
  const result = await deleteAvatar();
  if (result.ok) await refreshViewer();
  return result;
});

export const getEmails = createServerFn({ method: "GET" }).handler(async (): Promise<AccountEmail[]> => {
  await requireSession();
  return unwrap(await loadEmails());
});

export const saveEmail = createServerFn({ method: "POST" })
  .validator(emailSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return addEmail(data.email);
  });

export const removeEmail = createServerFn({ method: "POST" })
  .validator(emailSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return deleteEmail(data.email);
  });

export const getBlocked = createServerFn({ method: "GET" }).handler(async (): Promise<BlockedUser[]> => {
  await requireSession();
  return unwrap(await loadBlocked());
});

/** Sich selbst zu blockieren ignoriert Forgejo stillschweigend (BlockUser in services/user/block.go); Verzweigt lehnt ab */
export const changeBlocked = createServerFn({ method: "POST" })
  .validator(z.object({ login: slugSchema, blocked: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    const session = await requireSession();
    if (data.login.toLowerCase() === session.viewer.login.toLowerCase()) return { ok: false, reason: "invalid" };
    return setBlocked(data.login, data.blocked);
  });
