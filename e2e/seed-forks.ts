import type { Forgejo } from "./forgejo.ts";
import { type Api, client, SEED } from "./seed.ts";
import { OPERATIONS } from "./seed-operations.ts";

/**
 * Eine Quelle in acme und zwei Forks mit demselben Namen: der von alice liegt hinter der Quelle (ein Commit, ohne
 * eigene), der der Organisation workshop hat einen eigenen Commit, den die Quelle nicht kennt. Dazu ein Stern von
 * alice an der Quelle. Tests, die forken oder synchronisieren, legen eigene Personen und Repos an
 * (e2e/forks.spec.ts).
 */
export const FORKS = { repo: "upstream", behindFile: "NEWS.md", ownFile: "WORKSHOP.md" } as const;

/** Eine neue Datei auf dem Standard-Branch, also ein Commit */
export const addFile = (api: Api, repo: string, path: string) =>
  api("POST", `${repo}/contents/${path}`, {
    message: `Add ${path}`,
    content: Buffer.from(`# ${path}\n`).toString("base64"),
  });

export async function seedForks(forgejo: Forgejo): Promise<void> {
  const api = client(forgejo);
  const alice = client(forgejo, SEED.user);
  const source = `/repos/${SEED.org}/${FORKS.repo}`;
  // Der Stern kommt zuletzt; gibt es ihn, ist alles angelegt
  const starred = await alice("GET", `/user/starred/${SEED.org}/${FORKS.repo}`).then(
    () => true,
    () => false,
  );
  if (starred) return;
  // Nach einem abgebrochenen Lauf neu anfangen; Forgejo löst die Forks beim Löschen der Quelle nur ab
  for (const owner of [SEED.org, SEED.user, OPERATIONS.org]) {
    await api("DELETE", `/repos/${owner}/${FORKS.repo}`).catch(() => undefined);
  }
  await api("POST", `/orgs/${SEED.org}/repos`, {
    name: FORKS.repo,
    description: "Source of two forks",
    auto_init: true,
    readme: "Default",
  });
  await alice("POST", `${source}/forks`, {});
  await alice("POST", `${source}/forks`, { organization: OPERATIONS.org });
  await addFile(alice, `/repos/${OPERATIONS.org}/${FORKS.repo}`, FORKS.ownFile);
  await addFile(api, source, FORKS.behindFile);
  await alice("PUT", `/user/starred/${SEED.org}/${FORKS.repo}`);
}
