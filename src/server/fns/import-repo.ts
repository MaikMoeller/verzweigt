import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ImportState } from "../../lib/import-repo.ts";
import { importSchema } from "../../lib/schemas/import-repo.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import { currentSession } from "../auth/session.ts";
import { importState, startImport } from "../import-repo.ts";
import { unwrap } from "./shared.ts";

/**
 * Import eines Repos von einer Git-Adresse (`POST /repos/migrate`, routers/api/v1/repo/migrate.go) im Namen der
 * angemeldeten Person. Zugangsdaten gehen nur durch: Sie stehen weder im Log noch in einer Antwort. Welche Ziele erlaubt
 * sind, entscheidet Forgejo ([migrations] ALLOWED_DOMAINS, ALLOW_LOCALNETWORKS); Verzweigt ruft die Adresse nie selbst auf.
 */

async function requireLogin(): Promise<string> {
  const session = await currentSession();
  return session ? session.viewer.login : unwrap({ ok: false, error: "forbidden" });
}

export const importRepo = createServerFn({ method: "POST" })
  .validator(importSchema)
  .handler(
    async ({ data }): Promise<ImportState> =>
      startImport(await requireLogin(), {
        service: "git",
        clone_addr: data.address,
        auth_username: data.user || undefined,
        auth_password: data.password || undefined,
        repo_owner: data.owner,
        repo_name: data.name,
        description: data.description,
        private: data.private,
        mirror: data.mirror,
      }),
  );

/** Stand eines Imports, den dieselbe Person gestartet hat */
export const getImportState = createServerFn({ method: "GET" })
  .validator(z.object({ owner: slugSchema, name: slugSchema }))
  .handler(async ({ data }): Promise<ImportState> => importState(await requireLogin(), data.owner, data.name));
