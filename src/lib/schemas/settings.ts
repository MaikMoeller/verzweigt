import { z } from "zod";
import { UPDATE_STYLES } from "../settings-types.ts";
import { MERGE_STYLES } from "../types.ts";

const name = z.string().min(1).max(100);
export const repoSchema = z.object({ owner: name, repo: name });

/** Namen von Repos und Personen wie Forgejo sie erlaubt (AlphaDashDot in EditRepoOption, modules/structs/repo.go) */
export const SLUG = /^[A-Za-z0-9_.-]+$/;

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(SLUG)
  .refine((value) => value !== "." && value !== "..");

/** Leer oder eine Adresse mit http(s); Forgejo begrenzt die Website auf 1024 Zeichen */
const website = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(1024)]);

/** Alle Felder optional: Die Formulare schicken nur, was sich geändert hat (changedOptions in src/lib/repo-settings.ts) */
export const repoOptionsSchema = z
  .object({
    description: z.string().max(2048),
    website,
    private: z.boolean(),
    template: z.boolean(),
    defaultBranch: z.string().min(1).max(255),
    allowMerge: z.boolean(),
    allowRebase: z.boolean(),
    allowRebaseMerge: z.boolean(),
    allowSquash: z.boolean(),
    allowFastForwardOnly: z.boolean(),
    allowRebaseUpdate: z.boolean(),
    defaultMergeStyle: z.enum(MERGE_STYLES),
    defaultUpdateStyle: z.enum(UPDATE_STYLES),
    defaultDeleteBranchAfterMerge: z.boolean(),
    defaultAllowMaintainerEdit: z.boolean(),
    ignoreWhitespaceConflicts: z.boolean(),
    hasIssues: z.boolean(),
    hasPulls: z.boolean(),
    hasWiki: z.boolean(),
    hasReleases: z.boolean(),
    hasProjects: z.boolean(),
    hasPackages: z.boolean(),
    hasActions: z.boolean(),
  })
  .partial();
