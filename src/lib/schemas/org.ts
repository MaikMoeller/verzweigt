import { z } from "zod";
import { ORG_LIMITS, ORG_VISIBILITIES, TEAM_LIMITS, TEAM_UNITS, UNIT_ACCESS } from "../org.ts";
import { SLUG } from "./settings.ts";

/** Alle Felder optional: Das Formular schickt nur, was sich geändert hat (changedFields in src/lib/account.ts) */
export const orgOptionsSchema = z
  .object({
    fullName: z.string().trim().max(ORG_LIMITS.fullName),
    // Leer löscht die Adresse (Edit in routers/api/v1/org/org.go)
    email: z.union([z.literal(""), z.email().max(ORG_LIMITS.email)]),
    description: z.string().max(ORG_LIMITS.description),
    // ValidSiteUrl in EditOrgOption (modules/structs/org.go): leer oder http(s)
    website: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(ORG_LIMITS.website)]),
    location: z.string().trim().max(ORG_LIMITS.location),
    visibility: z.enum(ORG_VISIBILITIES),
    repoAdminChangeTeamAccess: z.boolean(),
  })
  .partial();

/** Wie CreateTeamOption: AlphaDashDot, höchstens 255 Zeichen; „new“ ist reserviert (IsUsableTeamName) */
export const teamInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(TEAM_LIMITS.name)
    .regex(SLUG)
    .refine((name) => name.toLowerCase() !== "new"),
  description: z.string().max(TEAM_LIMITS.description),
  admin: z.boolean(),
  // Mit Aufzählung als Schlüssel verlangt Zod alle Bereiche
  units: z.record(z.enum(TEAM_UNITS), z.enum(UNIT_ACCESS)),
  allRepos: z.boolean(),
  canCreateRepos: z.boolean(),
});
