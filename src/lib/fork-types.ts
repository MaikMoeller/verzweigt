/** Forks eines Repos: Typen der Oberfläche und Gründe, aus denen Forgejo ablehnt */

/**
 * Stand des Standard-Branches eines Forks gegenüber der Quelle: `behind` lässt sich synchronisieren, `protected` läge
 * auch nur hinten, die Person darf aber nicht auf den Branch pushen, `diverged` hat eigene Commits, und es fehlen
 * welche der Quelle, `current` hat alle Commits der Quelle.
 */
export type ForkSync = { state: "behind" | "protected"; behind: number } | { state: "diverged" } | { state: "current" };

export type ForkFailure =
  | "already_forked"
  | "name_taken"
  | "limit_reached"
  | "quota"
  | "forbidden"
  | "not_found"
  | "unknown";

export type ForkResult = { ok: true } | { ok: false; reason: ForkFailure };

export type SyncFailure = "not_possible" | "archived" | "forbidden" | "not_found" | "unknown";

export type SyncResult = { ok: true } | { ok: false; reason: SyncFailure };

/**
 * Namen, die Forgejo Repos nicht gibt (reservedRepoNames und reservedRepoPatterns in models/repo/repo.go, ohne Groß
 * und klein). Beim Forken antwortet es darauf mit 500 ohne Grund, deshalb prüft Verzweigt sie vorher.
 */
export const isReservedRepoName = (name: string) =>
  [".", "..", "-"].includes(name) || /\.(git|wiki|rss|atom)$/i.test(name);
