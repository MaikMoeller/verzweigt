import { z } from "zod";

export const splatSchema = z.object({
  owner: z.string().min(1).max(100),
  repo: z.string().min(1).max(100),
  splat: z.string().max(4096),
});
