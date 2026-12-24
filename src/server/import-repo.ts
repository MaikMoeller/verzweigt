import type { ImportFailure, ImportState } from "../lib/import-repo.ts";
import { config } from "./config.ts";
import { authHeaders } from "./forgejo/client.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { createJobs } from "./import-jobs.ts";
import { messageOf } from "./merge.ts";
import { newRepoFailure } from "./new-repo.ts";

type S = components["schemas"];

/** So lange wartet der Browser auf die erste Antwort, danach fragt er nach dem Stand */
const WAIT_MS = 8_000;
const KEEP_MS = 10 * 60_000;
/** Darüber gibt Verzweigt auf; Forgejo bricht das Klonen von sich aus nach zehn Minuten ab ([git.timeout] MIGRATE) */
const TIMEOUT_MS = 11 * 60_000;

const jobs = createJobs<ImportState>({ waitMs: WAIT_MS, keepMs: KEEP_MS });

/** Je Person, damit niemand den Stand eines fremden Imports erfährt */
const jobKey = (login: string, owner: string, repo: string) => `${login}:${owner}/${repo}`.toLowerCase();

/**
 * Grund eines gescheiterten Imports, gemessen an Forgejo 17.0.5: alles mit 422, unterscheidbar nur an der Meldung. Die
 * Meldung selbst geht nicht an den Browser und nicht ins Log, sie enthält die Ausgabe von git samt Adresse.
 */
export function importFailure(status: number, body: string): ImportFailure {
  const text = messageOf(body).toLowerCase();
  if (text.includes("authentication failed")) return "sign_in";
  if (text.includes("migration failed")) return "clone";
  if (/not allowed to import|disallowed|cloning from/.test(text)) return "address_blocked";
  return newRepoFailure(status, body);
}

/** `timeout` kennt nur das fetch von Bun */
type BunInit = RequestInit & { timeout: false };

async function migrate(options: S["MigrateRepoOptions"]): Promise<ImportState> {
  try {
    const response = await fetch(`${config().FORGEJO_URL}/api/v1/repos/migrate`, {
      method: "POST",
      headers: { ...(await authHeaders()), "content-type": "application/json" },
      body: JSON.stringify(options),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Sonst bricht Bun nach fünf Minuten ohne ein Byte ab; Forgejo antwortet erst, wenn das Klonen fertig ist
      timeout: false,
    } satisfies BunInit);
    if (response.ok) return { state: "done", owner: options.repo_owner ?? "", repo: options.repo_name };
    const reason = importFailure(response.status, await response.text());
    return { state: "failed", reason, leftover: reason === "sign_in" || reason === "clone" };
  } catch (error) {
    console.error("Import failed:", error instanceof Error ? error.name : "unknown error");
    // Forgejo klont womöglich weiter; gescheitert ist nur das Warten
    return { state: "unknown" };
  }
}

/** Startet den Import; dauert er länger als WAIT_MS, läuft er hier weiter und `importState` nennt den Stand */
export async function startImport(login: string, options: S["MigrateRepoOptions"]): Promise<ImportState> {
  const key = jobKey(login, options.repo_owner ?? login, options.repo_name);
  if (jobs.find(key) === null) return { state: "running" };
  return (await jobs.start(key, () => migrate(options))) ?? { state: "running" };
}

export function importState(login: string, owner: string, repo: string): ImportState {
  const found = jobs.find(jobKey(login, owner, repo));
  return found === undefined ? { state: "unknown" } : (found ?? { state: "running" });
}
