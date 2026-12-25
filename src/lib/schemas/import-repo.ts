import { z } from "zod";
import { slugSchema } from "./settings.ts";

export const importSchema = z.object({
  /** Zugangsdaten gehören in ihre Felder: In der Adresse stünden sie später als Quelle am Repo */
  address: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    // Läuft auch, wenn die Adresse schon als ungültig gilt
    .refine((value) => {
      const url = URL.parse(value);
      return !url?.username && !url?.password;
    }),
  user: z.string().max(255),
  password: z.string().max(4096),
  owner: slugSchema,
  name: slugSchema,
  description: z.string().trim().max(2048),
  private: z.boolean(),
  mirror: z.boolean(),
});
