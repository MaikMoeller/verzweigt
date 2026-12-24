import { z } from "zod";
import { AVATAR_MAX_BYTES, PROFILE_LIMITS } from "../account.ts";

/** Alle Felder optional: Das Formular schickt nur, was sich geändert hat (changedFields in src/lib/account.ts) */
export const profileSchema = z
  .object({
    fullName: z.string().trim().max(PROFILE_LIMITS.fullName),
    pronouns: z.string().trim().max(PROFILE_LIMITS.pronouns),
    // ValidSiteUrl in UserSettingsOptions (modules/structs/user.go): leer oder http(s)
    website: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(PROFILE_LIMITS.website)]),
    location: z.string().trim().max(PROFILE_LIMITS.location),
    description: z.string().max(PROFILE_LIMITS.description),
    hideEmail: z.boolean(),
    hidePronouns: z.boolean(),
    hideActivity: z.boolean(),
  })
  .partial();

export const emailSchema = z.object({ email: z.email().max(255) });

/** Base64 ohne „data:“-Präfix, wie UpdateUserAvatarOption es will; 1 MiB werden rund 1,4 Millionen Zeichen */
export const avatarSchema = z.object({
  image: z
    .string()
    .min(1)
    .max(Math.ceil(AVATAR_MAX_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
