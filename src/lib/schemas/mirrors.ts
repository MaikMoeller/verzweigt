import { z } from "zod";
import { DURATION } from "../webhooks.ts";

/** Go-Dauer; Forgejo verlangt mindestens [mirror] MIN_INTERVAL (10m) oder 0 für „aus“ */
export const intervalSchema = z.string().trim().max(32).regex(DURATION);

/** http(s) mit Benutzer und Passwort oder Token; SSH-Schlüssel erzeugt Verzweigt nicht (use_ssh) */
export const pushMirrorSchema = z.object({
  address: z.url({ protocol: /^https?$/ }).max(2048),
  username: z.string().max(255),
  password: z.string().max(4096),
  interval: intervalSchema,
  syncOnCommit: z.boolean(),
});
