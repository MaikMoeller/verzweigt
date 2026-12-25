import type { Page } from "@playwright/test";
import { api } from "./api.ts";
import { createUser } from "./seed-settings.ts";

/** Eigene Personen, Quelle und Organisationen für die Tests zu Forks, dazu die Bereiche der Seite */

const admin = api();

export const forkList = (page: Page) => page.getByRole("region", { name: "Forks", exact: true });
export const form = (page: Page) => page.getByRole("form", { name: "New fork" });
export const syncNotice = (page: Page) => page.getByRole("region", { name: "Fork and source" });

export type World = { owner: string; forker: string; orgs: string[]; source: string };

/** Eine Person mit Quelle `source`, eine zweite, die forkt, und Organisationen der ersten mit der zweiten im Team */
export async function world(prefix: string, orgCount = 0): Promise<World> {
  const owner = await createUser(admin, `${prefix}-owner`);
  const forker = await createUser(admin, `${prefix}-forker`);
  await admin("POST", `/admin/users/${owner}/repos`, { name: "source", auto_init: true, readme: "Default" });
  const orgs = Array.from({ length: orgCount }, (_, index) => `${owner}-org${index}`);
  await Promise.all(orgs.map((username) => admin("POST", `/admin/users/${owner}/orgs`, { username })));
  return { owner, forker, orgs, source: `/repos/${owner}/source` };
}

export async function destroy({ owner, forker, orgs }: World) {
  const destroyOrg = async (org: string) => {
    const repos = await admin<{ name: string }[]>("GET", `/orgs/${org}/repos`);
    await Promise.all(repos.map((repo) => admin("DELETE", `/repos/${org}/${repo.name}`)));
    await admin("DELETE", `/orgs/${org}`);
  };
  await Promise.all(orgs.map(destroyOrg));
  for (const login of [forker, owner]) await admin("DELETE", `/admin/users/${login}?purge=true`);
}
