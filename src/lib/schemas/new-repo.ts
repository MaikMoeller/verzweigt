import { z } from "zod";
import { slugSchema } from "./settings.ts";

/** Längen wie in CreateRepoOption (modules/structs/repo.go) */
export const newRepoSchema = z.object({
  owner: slugSchema,
  name: slugSchema,
  description: z.string().trim().max(2048),
  private: z.boolean(),
  init: z.boolean(),
  license: z.string().max(100),
  gitignore: z.string().max(100),
});
