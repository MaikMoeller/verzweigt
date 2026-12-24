import { z } from "zod";
import { HOOK_CONTENT_TYPES, HOOK_EVENT_MODES, HOOK_EVENTS } from "../webhooks.ts";

/** Forgejo nimmt nur http und https (IsValidURL in modules/validation/helpers.go) */
export const webhookSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
  contentType: z.enum(HOOK_CONTENT_TYPES),
  mode: z.enum(HOOK_EVENT_MODES),
  events: z.array(z.enum(HOOK_EVENTS)).max(HOOK_EVENTS.length),
  branchFilter: z.string().trim().max(1024),
  active: z.boolean(),
});
