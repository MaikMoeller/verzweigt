import type { NewRepoFailure } from "./new-repo.ts";

/** Import eines Repos von einer Git-Adresse, gemeinsam für Server und Browser */

export type ImportFailure = NewRepoFailure | "address_blocked" | "sign_in" | "clone";

/**
 * Stand eines Imports. `leftover`: Scheitert erst das Klonen, lässt Forgejo ein leeres Repo stehen, das den Namen
 * belegt. `unknown`: Der Server weiß nichts (mehr) davon, etwa nach einem Neustart.
 */
export type ImportState =
  | { state: "running" | "unknown" }
  | { state: "done"; owner: string; repo: string }
  | { state: "failed"; reason: ImportFailure; leftover: boolean };

/** Name aus der Adresse, wie Forgejo ihn beim Einfügen vorschlägt: der letzte Teil ohne `.git` */
export function repoNameFrom(address: string): string {
  const last = address
    .trim()
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .split("/")
    .at(-1);
  return (last ?? "").replace(/\.git$/, "").replace(/[^A-Za-z0-9_.-]/g, "-");
}
