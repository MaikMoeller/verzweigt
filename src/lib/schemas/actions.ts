import { z } from "zod";
import { isActionsName } from "../actions-settings.ts";

/** Werte von Secrets und Variablen; Forgejo begrenzt sie nicht eigens, Verzweigt auf 64 KiB */
const value = z.string().max(65_536);

export const secretSchema = z.object({
  name: z
    .string()
    .trim()
    .refine((name) => isActionsName(name, "secret")),
  value: value.min(1),
});

export const variableSchema = z.object({
  name: z
    .string()
    .trim()
    .refine((name) => isActionsName(name, "variable")),
  value: value.min(1),
});

export const runnerSchema = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().max(4096),
  ephemeral: z.boolean(),
});
