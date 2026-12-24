import { z } from "zod";

export const names = z.array(z.string().trim().min(1).max(255)).max(100);

export const deployKeySchema = z.object({
  title: z.string().trim().min(1).max(255),
  key: z.string().trim().min(1).max(16_384),
  readOnly: z.boolean(),
});

/** Forgejo verlangt mindestens eine Person oder ein Team (CreateTagProtection in routers/api/v1/repo/tag.go) */
export const tagRuleSchema = z
  .object({ pattern: z.string().trim().min(1).max(255), users: names, teams: names })
  .refine((value) => value.users.length + value.teams.length > 0, { path: ["users"] });
